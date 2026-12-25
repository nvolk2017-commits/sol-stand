import {api,scoped} from './api.js';
import {$,$$,esc,toast,modal,closeModal,errorBox,time,plural,hoursText,avatarHtml,dateKey,fullDate,money,key} from './ui.js';
import {hallThumb,fields,loading,failed,nothing,CHECK_SVG,CLOCK_SVG,arrow} from './maket.js';
// ТЗ 20.11.2026: «Анна Дмитриева · 1771» — the last 4 digits of the phone, as elsewhere.
const p4=phone=>{const d=String(phone||'').replace(/\D/g,'');return d.length>=4?` · ${d.slice(-4)}`:'';};

// 12.10.2026, §6: the waitlist. A trainer sees only statuses (never a queue
// position); staff see the order of every slot and manage holds.
const dayLabel=(iso,zone)=>new Intl.DateTimeFormat('ru-RU',{timeZone:zone,weekday:'short',day:'numeric',month:'long'}).format(new Date(iso));
const clientsText=n=>`${n} ${plural(n,'клиент','клиента','клиентов')}`;
const STATUS={waiting:['В листе ожидания','is-waiting'],offered:['Ожидает подтверждения','is-offered'],confirmed:['Подтверждено','is-confirmed'],cancelled:['Отменено','is-cancelled']};
const REASON={declined:'Вы отказались от закрепленного времени.',cancelled:'Заявка отменена.',expired:'Время занятия наступило — заявка закрыта без оплаты.'};

export function createWaitlist(ctx){
  const zone=ctx.config.studio.timezone;
  const slotLine=e=>`${esc(e.roomName)} · ${esc(dayLabel(e.startsAt,zone))} · ${time(e.startsAt,zone)}–${time(e.endsAt,zone)}`;

  // ---- A busy slot in the booking: join the waitlist ----
  function offerJoin(selection,{onJoined=()=>{}}={}){
    const room=ctx.config.rooms.find(r=>r.code===selection.roomCode)?.name||'',to=new Date(Date.parse(selection.startsAt)+selection.durationMinutes*60000).toISOString();
    modal('Лист ожидания',`<p>${esc(room)}${room?' · ':''}${esc(fullDate(selection.startsAt,zone))}<br>${time(selection.startsAt,zone)}–${time(to,zone)} · ${esc(clientsText(selection.clientCount))}</p><p class="payhint">Это время занято. Если место освободится, мы закрепим его за вами и пришлем уведомление.</p>
      <div id="wl-join-error" class="error" hidden></div><div class="opts"><button type="button" class="cta" id="wl-join-go">Встать в лист ожидания</button><button type="button" class="sbutton" id="wl-join-cancel">Отмена</button></div>`);
    $('#wl-join-cancel').onclick=closeModal;
    $('#wl-join-go').onclick=async e=>{const b=e.currentTarget;b.disabled=true;$('#wl-join-error').hidden=true;
      try{await api(scoped('/waitlist'),{method:'POST',body:selection});closeModal();toast('Вы в листе ожидания. Сообщим, если место освободится.');onJoined();}
      catch(error){b.disabled=false;errorBox($('#wl-join-error'),error);}};
  }

  // ---- Trainer: «Лист ожидания» in the calendar ----
  // ТЗ 15.11.2026: `date` limits the list to one day (the calendar's chosen date).
  async function trainerList(host,{focus=null,date=null,onAll=null,upcoming=false,room=null}={}){
    host.innerHTML=loading();
    let r;try{r=await api(scoped('/waitlist'));}catch(e){if(host.isConnected){host.innerHTML=failed(e,'wl-retry');$('#wl-retry').onclick=()=>trainerList(host,{focus,date,onAll,upcoming,room});}return;}
    if(!host.isConnected)return;
    if(room)r={...r,entries:r.entries.filter(e=>e.roomCode===room)};
    if(date)r={...r,entries:r.entries.filter(e=>dateKey(e.startsAt,zone)===date)};
    // «Все»: only live requests ahead, by date and time.
    if(upcoming)r={...r,entries:r.entries.filter(e=>['offered','waiting'].includes(e.status)&&Date.parse(e.startsAt)>Date.now()).sort((a,b)=>a.startsAt.localeCompare(b.startsAt))};
    const card=e=>{const [label,cls]=STATUS[e.status]||STATUS.cancelled;
      const today=dateKey(new Date(),zone)===dateKey(e.startsAt,zone);
      return `<article class="icebox mf-wait ${cls}" id="wl-${esc(e.id)}"><div class="mf-wtop"><div><h2>${esc(e.roomName)}</h2><div>${today?'Сегодня':esc(fullDate(e.startsAt,zone))}</div><div>${time(e.startsAt,zone)}–${time(e.endsAt,zone)} · ${esc(clientsText(e.clientCount))}</div><span class="bstatus${e.status==='confirmed'?' paid':''}">${e.status==='confirmed'?CHECK_SVG:CLOCK_SVG}${label}</span></div>${hallThumb(e.roomCode)}</div>
        ${e.status==='offered'&&e.swap?`<p>На это время у вас уже есть бронь в зале ${esc(e.swap.roomName)}. Выберите, какой зал оставить. Бронь перейдет вместе с оплатой, без удержаний и двойной оплаты.</p><div class="mf-acts"><button type="button" class="cta" data-swap="${esc(e.id)}">Перейти в ${esc(e.roomName)}</button><button type="button" class="sbutton" data-keep="${esc(e.id)}">Оставить ${esc(e.swap.roomName)}</button></div>`
        :e.status==='offered'?`<p>Время закреплено за вами. Подтвердите бронирование и оплатите его или откажитесь, и мы предложим время следующему.</p><div class="mf-acts"><button type="button" class="cta" data-confirm="${esc(e.id)}">Подтвердить бронирование</button><button type="button" class="sbutton" data-decline="${esc(e.id)}">Отказаться</button></div>`
        :e.status==='waiting'?`<div class="mf-acts"><button type="button" class="sbutton" data-leave="${esc(e.id)}">Выйти из листа ожидания</button></div>`
        :e.status==='confirmed'&&e.bookingId?`<div class="mf-acts"><a class="sbutton" href="#/bookings/${esc(e.bookingId)}">Открыть бронирование</a></div>`
        :`<p>${esc(REASON[e.reason]||REASON.cancelled)}</p>`}</article>`;};
    const live=r.entries.filter(e=>['offered','waiting'].includes(e.status)),past=r.entries.filter(e=>!['offered','waiting'].includes(e.status));
    host.innerHTML=`${live.length?live.map(card).join(''):nothing('Лист ожидания пуст',date?'На эту дату нет заявок в листе ожидания.':'Чтобы встать в лист ожидания, выберите при бронировании занятое время. Оно отмечено серым.',date&&onAll?'<button type="button" class="sbutton" id="wl-show-all">Показать все заявки</button>':'')}
      ${past.length?`<div class="practiceSOL"><details class="foldSOL mf-past"><summary>Завершенные · ${past.length}${arrow()}</summary><div>${past.map(card).join('')}</div></details></div>`:''}`;
    host.querySelector('#wl-show-all')?.addEventListener('click',()=>onAll?.());
    $$('[data-confirm]',host).forEach(b=>b.onclick=()=>{const e=r.entries.find(x=>x.id===b.dataset.confirm);
      ctx.trainerCalendar.wizard({roomCode:e.roomCode,startsAt:e.startsAt,durationMinutes:e.durationMinutes,clientCount:e.clientCount,date:dateKey(e.startsAt,zone),waitlistEntryId:e.id});});
    const close=(id,title,text,button,done)=>{modal(title,`<p>${text}</p><div id="wl-error" class="error" hidden></div><div class="opts"><button type="button" class="cta" id="wl-yes">${button}</button><button type="button" class="sbutton" id="wl-no">Отмена</button></div>`);
      $('#wl-no').onclick=closeModal;$('#wl-yes').onclick=async ev=>{ev.currentTarget.disabled=true;try{await api(scoped(`/waitlist/${id}/decline`),{method:'POST',body:{}});closeModal();toast(done);trainerList(host,{date,onAll,upcoming,room});}catch(error){ev.currentTarget.disabled=false;errorBox($('#wl-error'),error);}};};
    // ТЗ 15.11.2026: the trainer keeps one of two rooms at the same time.
    $$('[data-keep]',host).forEach(b=>b.onclick=()=>{const e=r.entries.find(x=>x.id===b.dataset.keep);close(e.id,`Оставить ${esc(e.swap.roomName)}?`,`Ваша бронь в зале ${esc(e.swap.roomName)} остается. Время в зале ${esc(e.roomName)} предложим следующему тренеру. Ничего не списывается.`,'Оставить',`Бронь в зале ${e.swap.roomName} сохранена.`);});
    $$('[data-swap]',host).forEach(b=>b.onclick=()=>swapRoom(r.entries.find(x=>x.id===b.dataset.swap),()=>trainerList(host,{date,onAll,upcoming,room})));
    $$('[data-decline]',host).forEach(b=>b.onclick=()=>close(b.dataset.decline,'Отказаться от времени?','Закрепление снимется, время предложим следующему тренеру в очереди. Ничего не списывается.','Отказаться','Вы отказались. Время передано следующему.'));
    $$('[data-leave]',host).forEach(b=>b.onclick=()=>close(b.dataset.leave,'Выйти из листа ожидания?','Если место освободится, мы его вам не предложим.','Выйти','Заявка отменена.'));
    showFocus(host,focus);
  }

  // ТЗ 15.11.2026: the rental moves to the freed room with its payments; no late fee.
  async function swapRoom(e,done){
    modal(`Перейти в ${e.roomName}?`,loading('Считаем стоимость…'));
    const currency=ctx.config.currencyCode;
    try{
      const booking=(await api(scoped(`/bookings/${e.swap.bookingId}`))).booking;
      const base={roomCode:e.roomCode,startsAt:e.startsAt,durationMinutes:e.durationMinutes,clientCount:e.clientCount,bookingId:booking.id,waitlistEntryId:e.id};
      let useSubscription=Boolean(booking.subscription&&!booking.subscription.returned),p;
      try{p=await api(scoped('/booking-preview'),{method:'POST',body:{...base,useSubscription}});}
      catch(err){if(!useSubscription)throw err;useSubscription=false;p=await api(scoped('/booking-preview'),{method:'POST',body:{...base,useSubscription}});}
      const q=p.quote,paid=booking.paidMinor||0,diff=q.chargeMinor-paid;
      if(!$('#modal').open)return;
      modal(`Перейти в ${e.roomName}?`,`<p>${esc(dayLabel(e.startsAt,zone))} · ${time(e.startsAt,zone)}–${time(e.endsAt,zone)}</p>
        ${fields([['Сейчас',esc(e.swap.roomName)],['Станет',esc(e.roomName)],...(useSubscription?[['Оплата','по абонементу']]:[['Стоимость в новом зале',money(q.chargeMinor,currency)],['Уже оплачено',money(paid,currency)],diff>0?[paid>0?'Доплатить':'К оплате',money(diff,currency)]:diff<0?['Разница к возврату',money(-diff,currency)]:null])])}
        ${booking.subscription&&!useSubscription?'<p class="payhint">Абонемент не подходит для этого зала: часы вернутся на абонемент, аренда станет разовой.</p>':''}
        <p class="payhint">Бронь в зале ${esc(e.swap.roomName)} освободится без удержания. У вас останется одна бронь на это время.</p>
        <div id="wl-error" class="error" hidden></div><div class="opts"><button type="button" class="cta" id="wl-yes">Перейти</button><button type="button" class="sbutton" id="wl-no">Отмена</button></div>`);
      $('#wl-no').onclick=closeModal;
      const requestKey=key();
      $('#wl-yes').onclick=async ev=>{ev.currentTarget.disabled=true;
        try{await api(scoped(`/bookings/${booking.id}`),{method:'PATCH',body:{roomCode:e.roomCode,startsAt:e.startsAt,durationMinutes:e.durationMinutes,clientCount:e.clientCount,waitlistEntryId:e.id,useSubscription,
          requestKey,expectedVersion:booking.version,expectedQuote:{configurationRevisionId:q.configurationRevisionId,amountMinor:q.amountMinor,chargeMinor:q.chargeMinor}}});
          closeModal();toast(`Готово: ваша бронь теперь в зале ${e.roomName}.`);done();}
        catch(error){ev.currentTarget.disabled=false;errorBox($('#wl-error'),error);}};
    }catch(error){$('#dialog-body').insertAdjacentHTML('beforeend',`<div class="error" role="alert">${esc(error.message)}</div>`);}
  }

  // ---- Staff: the queue ----
  async function staffPage(container,{focus=null}={}){
    container.innerHTML='<section class="page-heading"><div><h1>Лист ожидания</h1><p class="muted">Очередь по времени заявки. Освободившееся время закрепляется за первым подходящим тренером до его ответа.</p></div></section><div id="wl-staff"><p role="status">Загружаем…</p></div>';
    // ТЗ 17.12.2026: the requests a rental can be made for now look and act here exactly as on the home page.
    let r,ready=new Map();try{const [q,rd]=await Promise.all([api(scoped('/waitlist/queue')),api(scoped('/waitlist/ready')).catch(()=>({entries:[]}))]);r=q;for(const x of rd.entries||[])ready.set(x.id,x);}
    catch(e){$('#wl-staff').innerHTML=`<div class="error" role="alert">${esc(e.message)}</div>`;return;}
    const host=$('#wl-staff');if(!host)return;
    const live=r.entries.filter(e=>['offered','waiting'].includes(e.status)),past=r.entries.filter(e=>!['offered','waiting'].includes(e.status));
    const groups=new Map();for(const e of live){const k=`${e.roomCode}|${e.startsAt}|${e.durationMinutes}`;if(!groups.has(k))groups.set(k,[]);groups.get(k).push(e);}
    const readyNotice=e=>e.notice==='noted'?`Тренер уведомлен${e.staffNotedBy?` · отметил(а) ${esc(e.staffNotedBy)}`:''}`:e.notice==='call'?`Тренер еще не входил в приложение — позвоните${e.trainerPhone?`: <a href="tel:${esc(e.trainerPhone.replace(/[^0-9+]/g,''))}">${esc(e.trainerPhone)}</a>`:''}`:e.notice==='app'?'Тренеру отправлено уведомление в приложении':e.heldBy?`Ждет очереди. Сейчас время закреплено: ${esc(e.heldBy)}`:'Уведомление не отправлено: место свободно, тренер еще в очереди.';
    const readyRow=(e,x)=>`<div class="wl-row wl-ready-row ${e.status==='offered'?'is-offered':''}" id="wl-${esc(e.id)}">${avatarHtml(null,e.trainerName,'ava-sm')}<div class="wl-row-text"><strong>${e.status==='offered'?'':`${e.position}. `}${esc(e.trainerName)}${p4(e.trainerPhone)}</strong>
      <span class="small muted">${e.status==='offered'?'Время закреплено':`${e.position}-й в очереди`}</span></div></div>
      <p class="wl-freed">Время освободилось</p><p class="small wr-notice">${readyNotice(x)}</p>
      <div class="wl-ready-actions">${x.canBook?`<button type="button" class="wl-book" data-book-ready="${esc(e.id)}">Оформить аренду</button>`:''}${e.status==='offered'&&!e.trainerInvited?`<button type="button" class="secondary small-button" data-chat="${esc(e.trainerId)}">Написать тренеру</button>`:''}${e.status==='offered'&&!e.staffNotedAt?`<button type="button" class="secondary small-button" data-noted="${esc(e.id)}">Тренер уведомлен</button>`:''}
      <button type="button" class="text-button danger-text" data-cancel="${esc(e.id)}"${e.status==='offered'?' data-held="1"':''}>${e.status==='offered'?'Снять закрепление':'Убрать из очереди'}</button></div>`;
    const row=e=>ready.has(e.id)?readyRow(e,ready.get(e.id)):`<div class="wl-row ${e.status==='offered'?'is-offered':''}" id="wl-${esc(e.id)}">${avatarHtml(null,e.trainerName,'ava-sm')}<div class="wl-row-text"><strong>${e.status==='offered'?'':`${e.position}. `}${esc(e.trainerName)}${p4(e.trainerPhone)}</strong>
      <span class="small muted">${e.status==='offered'?`Время закреплено${e.staffNotedAt?` · тренер уведомлен${e.staffNotedBy?` (${esc(e.staffNotedBy)})`:''}`:' · ждем подтверждения'}`:`Заявка ${esc(dayLabel(e.createdAt,zone))}, ${time(e.createdAt,zone)} · ${esc(clientsText(e.clientCount))}`}</span>
      ${e.status==='offered'&&e.trainerInvited?`<p class="small wl-invited">Тренер еще не вошел в приложение — позвоните ему${e.trainerPhone?`: <a href="tel:${esc(e.trainerPhone.replace(/[^0-9+]/g,''))}">${esc(e.trainerPhone)}</a>`:''}.</p>`:''}
      ${e.status==='offered'?`<div class="wl-actions"><button type="button" class="primary small-button" data-book-for="${esc(e.id)}">Забронировать за тренера</button>${e.trainerInvited?'':`<button type="button" class="secondary small-button" data-chat="${esc(e.trainerId)}">Написать тренеру</button>`}${e.staffNotedAt?'':`<button type="button" class="secondary small-button" data-noted="${esc(e.id)}">Тренер уведомлен</button>`}<button type="button" class="text-button danger-text" data-cancel="${esc(e.id)}" data-held="1">Снять закрепление</button></div>`
      :`<div class="wl-actions"><button type="button" class="text-button danger-text" data-cancel="${esc(e.id)}">Убрать из очереди</button></div>`}</div></div>`;
    // Freed slots first (the queue order inside a slot is kept), then the rest by date.
    const isReady=list=>list.some(e=>ready.has(e.id));
    const ordered=[...groups.values()].sort((a,b)=>isReady(b)-isReady(a));
    host.innerHTML=`${groups.size?ordered.map(list=>isReady(list)?`<section class="card wl-group wl-ready"><h2 class="wl-group-title">${esc(list[0].roomName)} · ${esc(dayLabel(list[0].startsAt,zone))}</h2><p class="wl-ready-time">${time(list[0].startsAt,zone)}–${time(list[0].endsAt,zone)} · ${esc(hoursText(list[0].durationMinutes))}</p>${list.sort((a,b)=>ready.has(b.id)-ready.has(a.id)||(b.status==='offered')-(a.status==='offered')||(a.position||0)-(b.position||0)).map(row).join('')}</section>`
      :`<section class="card wl-group"><h2 class="wl-group-title">${slotLine(list[0])}</h2><p class="small muted">${esc(hoursText(list[0].durationMinutes))}</p>${list.sort((a,b)=>(b.status==='offered')-(a.status==='offered')||(a.position||0)-(b.position||0)).map(row).join('')}</section>`).join('')
      :'<div class="empty-state small-empty"><h2>Очередь пуста</h2><p class="muted">Здесь появятся тренеры, которые ждут занятое время.</p></div>'}
      ${past.length?`<details class="history wl-past card"><summary>Закрыто за 7 дней · ${past.length}</summary>${past.map(e=>`<div class="wl-row" id="wl-${esc(e.id)}">${avatarHtml(null,e.trainerName,'ava-sm')}<div class="wl-row-text"><strong>${esc(e.trainerName)}${p4(e.trainerPhone)}</strong><span class="small muted">${slotLine(e)} · ${esc({confirmed:'подтверждено',declined:'тренер отказался',cancelled:'снято студией или тренером',expired:'время наступило'}[e.reason]||e.reason)}</span></div></div>`).join('')}</details>`:''}`;
    showFocus(host,focus);
    $$('[data-chat]',host).forEach(b=>b.onclick=()=>ctx.startChat(b.dataset.chat));
    $$('[data-book-for]',host).forEach(b=>b.onclick=()=>{const e=r.entries.find(x=>x.id===b.dataset.bookFor);if(!e)return;
      ctx.openBooking(null,{date:dateKey(e.startsAt,zone),roomCode:e.roomCode,startsAt:e.startsAt,durationMinutes:e.durationMinutes,clientCount:e.clientCount,trainerId:e.trainerId,holder:'trainer',waitlistEntryId:e.id});});
    $$('[data-book-ready]',host).forEach(b=>b.onclick=async()=>{b.disabled=true;
      // As on the home page: the room is checked again right before the booking form opens.
      try{const fresh=await api(scoped('/waitlist/ready'));const e=fresh.entries.find(x=>x.id===b.dataset.bookReady);
        if(!e||!e.canBook){toast('Это время уже недоступно — список обновлен.');staffPage(container);return;}
        ctx.openBooking(null,{date:dateKey(e.startsAt,zone),roomCode:e.roomCode,startsAt:e.startsAt,durationMinutes:e.durationMinutes,clientCount:e.clientCount,trainerId:e.trainerId,holder:'trainer',...(e.status==='offered'?{waitlistEntryId:e.id}:{})});}
      catch(error){toast(error.message);}finally{b.disabled=false;}});
    $$('[data-noted]',host).forEach(b=>b.onclick=async()=>{b.disabled=true;try{await api(scoped(`/waitlist/${b.dataset.noted}/noted`),{method:'POST',body:{}});toast('Отмечено: тренер уведомлен. Бронирование он подтверждает сам.');staffPage(container);}catch(e){b.disabled=false;toast(e.message);}});
    $$('[data-cancel]',host).forEach(b=>b.onclick=()=>{const held=Boolean(b.dataset.held);
      modal(held?'Снять закрепление?':'Убрать из очереди?',`<p>${held?'Тренер получит уведомление, время предложим следующему в очереди.':'Тренер получит уведомление, что заявка закрыта.'}</p><div id="wl-error" class="error" hidden></div><div class="dialog-footer"><button type="button" class="secondary" id="wl-no">Отмена</button><button type="button" class="primary" id="wl-yes">${held?'Снять':'Убрать'}</button></div>`);
      $('#wl-no').onclick=closeModal;$('#wl-yes').onclick=async ev=>{ev.currentTarget.disabled=true;try{await api(scoped(`/waitlist/${b.dataset.cancel}/cancel`),{method:'POST',body:{}});closeModal();toast(held?'Закрепление снято.':'Заявка убрана.');staffPage(container);}catch(error){ev.currentTarget.disabled=false;errorBox($('#wl-error'),error);}};});
  }
  // 12.10.2026: a notification opens its own request — highlighted, scrolled to,
  // and taken out of the collapsed «завершенные» if it is already closed.
  function showFocus(host,id){
    if(!id)return;
    const el=host.querySelector(`#wl-${CSS.escape(id)}`);
    if(!el){toast('Эта заявка уже не в списке: прошло больше 30 дней или ее закрыли.');return;}
    const details=el.closest('details');if(details)details.open=true;
    el.classList.add('is-focus');
    requestAnimationFrame(()=>el.scrollIntoView({block:'center',behavior:'smooth'}));
    setTimeout(()=>el.classList.remove('is-focus'),4000);
  }
  return {offerJoin,trainerList,staffPage};
}
