import {api,scoped} from './api.js';
import {$,$$,esc,money,time,hoursText,plural,dateKey,statusText,paymentText,toast,mk,tidy} from './ui.js';
import {payState,CHECK_SVG,CLOCK_SVG,arrow} from './maket.js';
import {createAuditFormat} from './audit-format.js';
import {correctionMark,correctionButtons} from './journal.js';

// ТЗ 17.12.2026 and 24.12.2026: «История» — one view for the trainer's profile and for the trainer's card seen by staff.
// «Бронирования»: one card per rental under its present date, with everything that happened to it in order.
// «Другие действия»: what does not belong to a rental.
const ROLE={trainer:'Тренер',administrator:'Админ',owner:'Владелец'};
const PAY_CLASS={paid:'is-ok',awaiting:'is-warn',partial:'is-warn',refund_due:'is-warn'};

export async function mountTimeline(host,{path,zone,currency,onOpen,hint='Бронирований нет.'}){
  const fmt=createAuditFormat(zone),cap=s=>s?s[0].toUpperCase()+s.slice(1):s;
  const day=v=>new Intl.DateTimeFormat('ru-RU',{timeZone:zone,day:'numeric',month:'long'}).format(new Date(v));
  const year=v=>new Intl.DateTimeFormat('en',{timeZone:zone,year:'numeric'}).format(new Date(v)),thisYear=year(new Date());
  const moment=v=>`${day(v)}${year(v)===thisYear?'':` ${year(v)}`} · ${time(v,zone)}`;
  const slot=x=>x?.startsAt?`${day(x.startsAt)}, ${time(x.startsAt,zone)}${x.endsAt?`–${time(x.endsAt,zone)}`:''}`:'';
  const dayTitle=k=>cap(new Intl.DateTimeFormat('ru-RU',{weekday:'long',day:'numeric',month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(`${k}T12:00:00Z`)));
  const who=a=>ROLE[a.role]?`${ROLE[a.role]} · ${a.name}`:a.name;
  const before=(start,at)=>{const m=Math.round((Date.parse(start)-Date.parse(at))/60000);if(m<=0)return 'после начала';if(m<60)return `за ${m} мин до начала`;const h=Math.floor(m/60),d=Math.floor(h/24);return d>=2?`за ${d} ${plural(d,'день','дня','дней')} до начала`:`за ${h} ${plural(h,'час','часа','часов')} до начала`;};
  const diff=rows=>rows.length?`<dl class="tl-diff">${rows.map(x=>`<div><dt>${esc(x.label)}</dt><dd>${'was' in x?`<s>${esc(x.was||'—')}</s> <b class="tl-new">${esc(x.now||'—')}</b>`:esc(x.now)}</dd></div>`).join('')}</dl>`:'';
  const line=t=>t?`<p class="tl-sum">${t}</p>`:'';
  const drop=(o,keys)=>Object.fromEntries(Object.entries(o).filter(([k])=>!keys.includes(k)));

  function bookingEvent(e,n){
    const b=e.before||{},a=e.after||{},changed=k=>k in b&&k in a&&JSON.stringify(b[k])!==JSON.stringify(a[k]);
    let title=e.label||'Изменение',extra='',rows=[];
    const only=(...keys)=>fmt.changes(Object.fromEntries(keys.filter(k=>k in b).map(k=>[k,b[k]])),Object.fromEntries(keys.filter(k=>k in a).map(k=>[k,a[k]])));
    if(e.action==='booking.created'){title='Бронирование создано';
      extra=line(esc([slot(a),a.roomName].filter(Boolean).join(' · ')))+line(a.discountMinor>0?`Скидка ${money(a.discountMinor,currency)}: <s>${money((a.chargeMinor??a.amountMinor)+a.discountMinor,currency)}</s> ${money(a.chargeMinor??a.amountMinor,currency)}`:'');}
    else if(e.action==='booking.updated'){const moved=changed('startsAt');
      title=moved?'Бронирование перенесено':changed('roomName')||changed('roomCode')?'Изменен зал':changed('discountMinor')&&(a.discountMinor||0)>(b.discountMinor||0)?'Применена скидка':'Бронирование изменено';
      if(moved)extra=`<p class="tl-sum tl-move"><s>${esc(slot(b))}</s><span>${esc(slot(a))}</span></p>`;
      const skip=[...(moved?['startsAt','endsAt']:changed('durationMinutes')?['endsAt']:[]),'balanceDueMinor',...(changed('chargeMinor')?['amountMinor','priceMinor']:[])];rows=fmt.changes(drop(b,skip),drop(a,skip));}
    else if(e.action==='booking.payment'){const sub=a.subscription&&!b.subscription;title=sub?'Списание по абонементу':a.paymentStatus==='paid'?'Бронирование оплачено':'Оплата';
      const paid=(a.paidMinor||0)-(b.paidMinor||0);extra=line([paid>0?money(paid,currency):'',sub&&a.subscription?.name?esc(a.subscription.name):''].filter(Boolean).join(' · '));rows=a.paymentStatus==='paid'?[]:only('paymentStatus','balanceDueMinor');}
    else if(e.action==='booking.cancelled'){title='Бронирование отменено';const reason=a.cancellationReason||b.cancellationReason,start=b.startsAt||a.startsAt;
      extra=line(esc([start?before(start,e.createdAt):'',reason||(typeof a.reason==='string'?a.reason:'')].filter(Boolean).join(' · ')))+line((a.chargeMinor||0)>0?`Удержано ${money(a.chargeMinor,currency)}`:'')+line((a.refundDueMinor||0)>0?`К возврату ${money(a.refundDueMinor,currency)}`:'');}
    else if(e.action==='booking.refund'){title='Возврат денег';const back=(b.paidMinor||0)-(a.paidMinor||0);extra=line(back>0?money(back,currency):'');rows=only('refundDueMinor');}
    else if(e.action==='booking.no_show'){title='Отмечена неявка';extra=line((a.chargeMinor||0)>0?`Удержано ${money(a.chargeMinor,currency)}`:'');}
    else if(e.undo){title=e.label||'Запись исправлена';extra=line(e.undo.label?`«${esc(e.undo.label)}»`:'')+line(e.undo.reason?`Причина: ${esc(e.undo.reason)}`:'');}
    else if(e.action==='booking.completed')title='Аренда завершена';
    else rows=fmt.changes(b,a);
    return `<li class="tl-ev is-numbered"><span class="tl-num" aria-hidden="true">${n}</span><div class="tl-ev-body"><strong>${esc(title)}</strong><p class="small muted">${esc(moment(e.createdAt))} · ${esc(who(e.actor))}</p>${extra}${diff(rows)}${correctionMark(e.correction,zone)}${correctionButtons(e)}</div></li>`;
  }
  const card=b=>{const price=b.chargeMinor??b.amountMinor,pay=b.status==='cancelled'&&!b.paidMinor&&!b.refundDueMinor?'':b.subscription&&!b.subscription.returned?'По абонементу':paymentText[b.paymentStatus]||'';
    const gross=b.status==='cancelled'&&!price&&b.amountMinor>0?`<s>${money(b.amountMinor,currency)}</s> `:b.discountMinor>0?`<s>${money(price+b.discountMinor,currency)}</s> `:'';
    if(mk()){const [label,ok]=payState(b);return `<details class="tl-card icebox"><summary><b>${esc(b.roomName||b.roomCode)}</b><span>${time(b.startsAt,zone)}–${time(b.endsAt,zone)} · ${esc(hoursText(b.durationMinutes))}</span><span>${b.clientCount} ${plural(b.clientCount,'клиент','клиента','клиентов')}${b.clientNames?.length?`: ${esc(b.clientNames.join(', '))}`:''} · ${gross}${money(price,currency)}</span>${b.status==='confirmed'?'<em class="mk-ok">Подтверждено</em>':b.status==='cancelled'?'<em>Отменено</em>':b.status==='no_show'?'<em>Неявка</em>':''}${b.status==='cancelled'?'':`<span class="mk-pay${ok?' is-paid':''}">${ok?CHECK_SVG:CLOCK_SVG}${label}</span>`}${arrow()}</summary><ol class="tl-list">${b.events.map((e,i)=>bookingEvent(e,i+1)).join('')||'<li>Записей нет.</li>'}</ol><button type="button" class="sbutton mk-wide" data-booking="${esc(b.id)}">Открыть бронирование</button></details>`;}
    return `<details class="tl-card${mk()?' icebox':''} status-${esc(b.status)}"><summary><div class="tl-sum-top"><strong>${esc(b.roomName||b.roomCode)}</strong><span class="tl-chips"><span class="tl-chip st-${esc(b.status)}">${esc(statusText[b.status]||b.status)}</span>${pay?`<span class="tl-chip ${PAY_CLASS[b.paymentStatus]||''}">${esc(pay)}</span>`:''}</span></div>
      <div class="tl-sum-time">${time(b.startsAt,zone)}–${time(b.endsAt,zone)} · ${esc(hoursText(b.durationMinutes))}</div>
      <div class="tl-sum-meta"><span>${b.clientCount} ${plural(b.clientCount,'клиент','клиента','клиентов')}${b.clientNames?.length?`: ${esc(b.clientNames.join(', '))}`:''}</span><span>${b.status==='cancelled'&&!price&&b.amountMinor>0?`<s class="muted">${money(b.amountMinor,currency)}</s> `:b.discountMinor>0?`<s class="muted">${money(price+b.discountMinor,currency)}</s> `:''}${money(price,currency)}</span>${b.giftDiscount?`<b class="gift-badge"><span class="gb-word">Скидка </span>${b.giftDiscount.percent}%</b>`:''}</div></summary>
      <ol class="tl-list">${b.events.map((e,i)=>bookingEvent(e,i+1)).join('')||'<li class="small muted">Записей нет.</li>'}</ol>
      <button type="button" class="text-button small" data-booking="${esc(b.id)}">Открыть бронь</button></details>`;};
  const group=(list,at,draw)=>{const days=new Map();for(const x of list){const k=dateKey(at(x),zone);if(!days.has(k))days.set(k,[]);days.get(k).push(x);}
    return [...days.keys()].sort().reverse().map(k=>`<section class="tl-day"><h3 class="tl-day-title">${esc(dayTitle(k))}</h3>${draw(days.get(k))}</section>`).join('');};
  const otherEvent=e=>`<li class="tl-ev"><span class="tl-dot" aria-hidden="true"></span><div class="tl-ev-body"><strong>${esc(e.label||'Запись старого формата')}</strong><p class="small muted">${time(e.createdAt,zone)} · ${esc(who(e.actor))}</p>${e.undo?line([e.undo.label?`«${esc(e.undo.label)}»`:'',e.undo.reason?`Причина: ${esc(e.undo.reason)}`:''].filter(Boolean).join(' · ')):diff(fmt.changes(e.before,e.after))}${correctionMark(e.correction,zone)}${correctionButtons(e)}</div></li>`;
  const others=list=>group(list,e=>e.createdAt,l=>`<ol class="tl-list card${mk()?' icebox':''}">${l.map(otherEvent).join('')}</ol>`);

  let r=await api(scoped(path)),tab='bookings';if(!host.isConnected)return;
  host.innerHTML=mk()?`<div class="mybook"><div class="bfilter" role="group" aria-label="История"><button type="button" data-th="bookings" aria-pressed="true">Бронирования</button><button type="button" data-th="other" aria-pressed="false">Другие действия</button></div></div><div data-th-body></div>`:`<div class="seg th-seg" role="tablist"><a role="tab" href="#" data-th="bookings" aria-selected="true">Бронирования</a><a role="tab" href="#" data-th="other" aria-selected="false">Другие действия</a></div><div data-th-body></div>`;
  const body=$('[data-th-body]',host);
  const draw=()=>{
    body.innerHTML=tab==='bookings'?r.bookings.length?`${group(r.bookings,b=>b.startsAt,l=>l.sort((x,y)=>Date.parse(x.startsAt)-Date.parse(y.startsAt)).map(card).join(''))}${r.nextCursor?'<button type="button" class="secondary" data-th-more>Показать более ранние</button>':''}`:`<p class="muted small th-empty">${esc(hint)}</p>`
      :`${r.other.length?others(r.other):'<p class="muted small th-empty">Других действий нет.</p>'}${r.archive.length?`<details class="history tl-archive"><summary>Архив действий · ${r.archive.length}</summary>${others(r.archive)}</details>`:''}`;
    onOpen?.(body);
    $('[data-th-more]',body)?.addEventListener('click',async e=>{e.target.disabled=true;
      try{const next=await api(scoped(`${path}?${new URLSearchParams({cursor:r.nextCursor})}`));if(!body.isConnected)return;const open=new Set($$('.tl-card[open] [data-booking]',body).map(x=>x.dataset.booking));r={...r,bookings:[...r.bookings,...next.bookings],nextCursor:next.nextCursor};draw();$$('.tl-card',body).forEach(c=>{if(open.has($('[data-booking]',c).dataset.booking))c.open=true;});}
      catch(error){toast(error.message);e.target.disabled=false;}});
  };
  $$('[data-th]',host).forEach(a=>a.onclick=e=>{e.preventDefault();tab=a.dataset.th;$$('[data-th]',host).forEach(x=>x.setAttribute(mk()?'aria-pressed':'aria-selected',String(x===a)));draw();});
  draw();
}
