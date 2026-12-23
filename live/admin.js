import {createAuditFormat} from './audit-format.js';
import {api,scoped,uploadFile} from './api.js';
import {$,$$,esc,key,money,fullDate,time,option,modal,closeModal,toast,errorBox,clearError,busy,dateKey,addDays,statusText,paymentText,methodText,hoursText,avatarHtml,plural} from './ui.js';
import {bookingTone} from './calendar.js';
import {LIST_ICONS} from './lists.js';
import {tabOf} from './subscriptions.js';
const svgIcon=d=>`<svg class="ah-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;

// ТЗ §5–6: owner and administrator cabinet.
export function createAdmin(ctx){
  const caps=ctx.config.capabilities,currency=ctx.config.currencyCode,zone=ctx.config.studio.timezone;
  const rooms=Object.fromEntries(ctx.config.rooms.map(r=>[r.code,r.name]));
  let generation=0;const guard=()=>{const g=++generation;return ()=>g===generation;};
  const when=iso=>`${fullDate(iso,zone)}, ${time(iso,zone)}`;
  const day=iso=>new Intl.DateTimeFormat('ru-RU',{day:'numeric',month:'long',timeZone:'UTC'}).format(new Date(`${iso}T12:00:00Z`));
  const STATUS={active:'Активен',invited:'Приглашён',blocked:'Заблокирован',archived:'В архиве'};

  // ---- Сводка дня ----
  // 21.10.2026, §2: every figure opens its own page; occupancy moved to «Загрузка залов».
  const holderOf=b=>`${b.holder||'—'}${b.holderPhone4?` · ${b.holderPhone4}`:''}`;
  const dayRow=b=>`<li><button class="booking-row ${bookingTone(b)}" data-booking="${esc(b.id)}"><span><strong>${time(b.startsAt,zone)}–${time(b.endsAt,zone)} · ${esc(rooms[b.roomCode]||b.roomCode)}</strong><span class="small muted">${esc(holderOf(b))} · ${b.clientCount} кл.</span></span><span class="row-badges"><span class="badge">${statusText[b.status]||esc(b.status)}</span><span class="small">${b.paidMinor>=b.chargeMinor?'оплачено':`к оплате ${money(b.chargeMinor-b.paidMinor,currency)}`}</span></span></button></li>`;
  const bindRows=host=>$$('[data-booking]',host).forEach(b=>b.onclick=()=>ctx.openDetail(b.dataset.booking));
  // ТЗ 07.11.2026: «Суббота, 7 ноября 2026 года».
  const longDay=iso=>{const p=Object.fromEntries(new Intl.DateTimeFormat('ru-RU',{weekday:'long',day:'numeric',month:'long',year:'numeric',timeZone:'UTC'}).formatToParts(new Date(`${iso}T12:00:00Z`)).map(x=>[x.type,x.value]));return `${p.weekday[0].toUpperCase()}${p.weekday.slice(1)}, ${p.day} ${p.month} ${p.year} года`;};
  // ТЗ 07.12.2026: minimal line icons for «Новые тренеры».
  const ICONS={
    wallet:'<path d="M4.5 8V17.5A2.5 2.5 0 0 0 7 20h12.5V9H7a2.5 2.5 0 0 1-2.5-2.5v0A2.5 2.5 0 0 1 7 4h10v5"/><path d="M16 14.5h.01"/>',
    bars:'<path d="M6 20v-5M12 20V9M18 20V4"/>',
    clock:'<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
    refund:'<path d="M4.6 13a7.5 7.5 0 1 0 2.1-6.3"/><path d="M4.5 4v4.5H9"/>',
    clip:'<rect x="5.5" y="4.5" width="13" height="16" rx="2.5"/><path d="M9.5 4.5V4a1.5 1.5 0 0 1 1.5-1.5h2A1.5 1.5 0 0 1 14.5 4v.5"/><path d="m9 13 2.2 2.2L15.5 11"/>',
    up:'<path d="M7.5 16.5 16.5 7.5M9.5 7.5h7v7"/>',
    chev:'<path d="m9.5 6 6 6-6 6"/>',
    arrow:'<path d="M5 12h14M13 6l6 6-6 6"/>',
    back:'<path d="M19 12H5M11 6l-6 6 6 6"/>',
    userPlus:'<circle cx="10" cy="8" r="3.4"/><path d="M4 19.5c.8-3.2 3.1-4.9 6-4.9 1.2 0 2.3.3 3.2.8"/><path d="M18 14.5v5M15.5 17h5"/>',
    chat:'<path d="M4.5 6.5A2.5 2.5 0 0 1 7 4h10a2.5 2.5 0 0 1 2.5 2.5v7A2.5 2.5 0 0 1 17 16h-6.5L6 19.5V16H7a2.5 2.5 0 0 1-2.5-2.5z"/><path d="M8.5 8.5h7M8.5 11.5h4.5"/>',
    close:'<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>',
    users:'<circle cx="9" cy="8.5" r="3.2"/><circle cx="16.5" cy="9" r="2.6"/><path d="M3.5 19c.7-3 2.8-4.6 5.5-4.6s4.8 1.6 5.5 4.6M15.2 14.5c2.5-.2 4.4 1.3 5.2 4"/>'};
  const ico=(k,cls='')=>`<svg class="ah-ico${cls?` ${cls}`:''}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[k]}</svg>`;
  const cap=s=>s?s[0].toUpperCase()+s.slice(1):s;
  const monthNom=ym=>new Intl.DateTimeFormat('ru-RU',{month:'long',timeZone:'UTC'}).format(new Date(`${ym}-15T12:00:00Z`));
  async function home(container){
    const alive=guard(),todayKey=()=>dateKey(new Date(),zone);let date=ctx.homeDate||todayKey(),followsToday=date===todayKey();
    container.innerHTML=`<section class="handover" id="home-handover" hidden></section><section class="admin-home-head"><label class="summary-date"><span id="summary-date-text">${esc(longDay(date))}</span><input type="date" id="summary-date" value="${date}" aria-label="Дата сводки"></label></section><div id="summary"><p role="status">Загружаем сводку…</p></div>`;
    const isToday=()=>date===todayKey();
    // ТЗ 07.12.2026: «Финансы» — the chosen day only (today by default), no «День / Неделя / Месяц».
    // ТЗ 17.12.2026: «Стоимость аренды» and «Задолженности» as two separate cards under the goal, «Закрытие смены» right below them.
    const loadFinance=async()=>{const host=$('#home-finance');if(!host)return;
      try{const f=await api(scoped(`/finance-summary?${new URLSearchParams({from:date,to:date})}`));if(!alive()||!host.isConnected)return;
        const tile=(label,value,hint,href)=>`<a href="${href}" class="hf-tile"><span class="hf-label">${label}</span><strong>${value}</strong><span class="hf-hint"><span>${hint}</span>${ico('chev','ah-chev')}</span></a>`;
        host.innerHTML=`<div class="hf-grid">${tile('Стоимость аренды',money(f.accruedMinor,currency),`аренд: ${f.rentals}`,`#/day-bookings?date=${date}`)}${tile('Задолженности',money(f.unpaid.totalMinor,currency),`должников: ${f.unpaid.holders}`,'#/debts')}</div>
          <a class="shift-cta hf-shift" href="#/shift-close?date=${date}">${ico('clip','hf-ico')}<span>Закрытие смены</span>${ico('arrow','hf-arrow')}</a>`;
      }catch(e){if(alive())host.innerHTML=`<div class="error" role="alert">${esc(e.message)}</div>`;}};
    // ТЗ 17.12.2026: «От предыдущей смены» — the closing comment of the previous administrator; × reads it.
    const loadHandover=async()=>{const host=$('#home-handover');if(!host)return;
      try{const {handover:h}=await api(scoped('/shift-handover'));if(!alive()||!host.isConnected)return;
        if(!h){host.hidden=true;host.innerHTML='';return;}
        if(host.dataset.id===h.notificationId&&!host.hidden)return;host.dataset.id=h.notificationId;host.hidden=false;
        const when=new Intl.DateTimeFormat('ru-RU',{day:'numeric',month:'long',timeZone:zone}).format(new Date(h.closedAt));
        host.innerHTML=`<div class="handover-head">${ico('chat')}<h2>От предыдущей смены</h2><button type="button" class="handover-x" aria-label="Закрыть комментарий">${ico('close')}</button></div>
          <p class="handover-text">${esc(h.comment)}</p><p class="handover-meta">${esc(h.closedBy)} · ${esc(when)}, ${time(h.closedAt,zone)}</p>`;
        $('.handover-x',host).onclick=async ev=>{ev.currentTarget.disabled=true;
          try{await api(scoped('/notifications/read'),{method:'POST',body:{ids:[h.notificationId]}});host.hidden=true;host.innerHTML='';ctx.refreshNotifications?.();}
          catch(e){ev.currentTarget.disabled=false;toast(e.message);}};}
      catch{host.hidden=true;}};
    // ТЗ 07.12.2026: «Загрузка залов сегодня» — the day only; other periods — in «Подробнее».
    const loadOccupancy=async()=>{const host=$('#home-occupancy');if(!host)return;
      try{const r=await api(scoped(`/occupancy?${new URLSearchParams({from:date,to:date})}`));if(!alive()||!host.isConnected)return;
        const h=v=>String(Math.round(v/6)/10).replace('.',',');
        $('#home-occ-title').textContent=isToday()?'Загрузка залов сегодня':`Загрузка залов · ${day(date)}`;
        host.innerHTML=`<div class="occ-home">${r.rooms.map(x=>`<div class="occ-row"><span class="occ-name">${esc(x.roomName)}</span><div class="meter"><span style="width:${Math.min(100,x.percent)}%"></span></div><strong>${x.percent}%</strong><span class="small muted occ-h">${h(x.bookedMinutes)} ч из ${h(x.openMinutes)} ч</span></div>`).join('')}
          <div class="occ-row occ-total"><span class="occ-name">Вся студия</span><div class="meter"><span style="width:${Math.min(100,r.total.percent)}%"></span></div><strong>${r.total.percent}%</strong><span class="small muted occ-h">${h(r.total.bookedMinutes)} ч из ${h(r.total.openMinutes)} ч</span></div></div>
          <a class="go" href="#/occupancy?from=${date}&to=${date}">Подробнее</a>`;
      }catch(e){if(alive())host.innerHTML=`<div class="error" role="alert">${esc(e.message)}</div>`;}};
    // ТЗ 01.12.2026: cancelled paid rentals with money still due back — not to be missed.
    const loadRefunds=async()=>{const host=$('#home-refunds');if(!host)return;
      try{const r=await api(scoped('/refunds-due'));if(!alive()||!host.isConnected)return;
        if(!r.due.length&&!r.processed.length){host.hidden=true;return;}host.hidden=false;
        const row=(x,done)=>`<li><button type="button" class="refund-row${x.isNew&&!done?' is-new':''}" data-booking="${esc(x.bookingId)}"><span class="refund-text"><strong>${esc(x.holder||'—')}${x.holderPhone4?` · ${esc(x.holderPhone4)}`:''}${x.isNew&&!done?' <span class="new-dot">новый</span>':''}</strong><span class="small muted">аренда ${esc(fullDate(x.startsAt,zone))}, ${time(x.startsAt,zone)} · ${esc(x.roomName||'')} · отменена ${esc(fullDate(x.cancelledAt,zone))}${done&&x.processedAt?` · оформлено ${esc(fullDate(x.processedAt,zone))}`:''}</span></span><strong class="refund-sum">${done?'✓':money(x.refundDueMinor,currency)}</strong></button></li>`;
        host.innerHTML=`<div class="section-head"><h2>Возвраты ${r.due.length?`<span class="counter">${r.due.length}</span>`:''}</h2>${r.newCount?`<span class="small refund-new">новых: ${r.newCount}</span>`:''}</div>
          ${r.due.length?`<p class="small muted">Отменённые оплаченные аренды — нужно вернуть ${money(r.totalMinor,currency)}. Откройте бронь: «Положить на депозит» или «Отметить возврат».</p><ul class="refund-list">${r.due.map(x=>row(x,false)).join('')}</ul>`:'<p class="small muted">Все возвраты оформлены.</p>'}
          ${r.processed.length?`<details class="history"><summary>Оформлены за 14 дней · ${r.processed.length}</summary><ul class="refund-list">${r.processed.map(x=>row(x,true)).join('')}</ul></details>`:''}`;
        bindRows(host);}
      catch{host.hidden=true;}};
    // ТЗ 07.12.2026: «Лист ожидания» — only the requests a rental can be made for now, above «Возвраты».
    const loadWaitlist=async()=>{const host=$('#home-waitlist');if(!host)return;
      try{const r=await api(scoped('/waitlist/ready'));if(!alive()||!host.isConnected)return;
        host.innerHTML=`<div class="section-head"><h2>Лист ожидания ${r.count?`<span class="counter wr-counter">${r.count}</span>`:''}</h2><a class="small text-link" href="#/waitlist">Вся очередь</a></div>${readyList(r.entries)}`;
        bindReady(host,loadWaitlist);}
      catch{host.innerHTML='<div class="section-head"><h2>Лист ожидания</h2></div><p class="small muted">Не удалось загрузить.</p>';}};
    // ТЗ 01.12.2026 (2): «Цель выручки» of the month — the owner sets it, everyone on staff sees the progress.
    const loadGoal=async()=>{const host=$('#home-goal');if(!host)return;
      try{const g=await api(scoped('/revenue-goal'));if(!alive()||!host.isConnected)return;
        if(g.planMinor==null){if(g.canEdit){host.hidden=false;host.innerHTML='<a class="goal-empty" href="#/finances">Цель выручки на месяц не задана — задать</a>';}else host.hidden=true;return;}
        const pct=Math.max(0,g.percent||0),w=Math.min(100,pct);host.hidden=false;
        // ТЗ 17.12.2026: a click on the goal opens how the month's revenue is made up.
        host.classList.add('is-link');host.tabIndex=0;host.setAttribute('role','button');host.setAttribute('aria-label','Структура выручки за месяц');
        host.onclick=ev=>{if(ev.target.closest('a'))return;goalWindow(g);};host.onkeydown=ev=>{if(ev.key==='Enter'||ev.key===' '){ev.preventDefault();goalWindow(g);}};
        host.innerHTML=`<div class="goal-head"><span class="goal-title">Цель выручки · ${esc(new Intl.DateTimeFormat('ru-RU',{month:'long'}).format(new Date(`${g.month}-15T12:00:00Z`)))}</span>${g.canEdit?'<a class="goal-edit" href="#/finances">Изменить</a>':''}</div>
          <p class="goal-line"><strong>${money(g.factMinor,currency)}</strong> из ${money(g.planMinor,currency)} · ${String(pct).replace('.',',')}%</p>
          <div class="goal-bar${g.done?' is-done':''}" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(w)}" aria-label="Выполнение цели выручки"><span style="width:${w}%"></span></div>
          ${g.done?'<p class="goal-done">Цель месяца выполнена</p>':''}`;}
      catch{host.hidden=true;}};
    // ТЗ 07.12.2026: «Новые тренеры» — a compact card, the list opens on its own page.
    const loadNewTrainers=async()=>{const host=$('#home-newtr');if(!host)return;
      try{const n=await api(scoped('/new-trainers'));if(!alive()||!host.isConnected)return;
        host.innerHTML=`<span class="nt-card-ico">${ico('userPlus')}</span><span class="nt-card-text"><strong>Новые тренеры</strong><span>Регистрации за ${esc(monthNom(n.month))}</span></span><strong class="nt-card-count">${n.count}</strong>${ico('chev','ah-chev')}`;}
      catch{host.hidden=true;}};
    // ТЗ 08.12.2026: «Расходники» and «Скидки» at the very bottom, with the count of open positions.
    const listCard=(id,icon,title,sub,count)=>{const host=$(id);if(host)host.innerHTML=`<span class="nt-card-ico">${svgIcon(LIST_ICONS[icon])}</span><span class="nt-card-text"><strong>${title}</strong><span>${sub}</span></span><strong class="nt-card-count">${count}</strong>${ico('chev','ah-chev')}`;};
    const loadLists=async()=>{
      ctx.kiosk?.homeCard($('#home-kiosk'));
      try{const s=await api(scoped('/supplies'));if(alive())listCard('#home-supplies','box','Расходники','Нужно закупить',s.openCount);}catch{const h=$('#home-supplies');if(h)h.hidden=true;}
      try{const d=await api(scoped('/gift-discounts'));if(alive())listCard('#home-discounts','gift','Скидки','Подарочные и индивидуальные',d.activeCount);}catch{const h=$('#home-discounts');if(h)h.hidden=true;}};
    let built=false;
    function build(){if(built&&$('#home-finance'))return;built=true;
      $('#summary').innerHTML=`<section class="goal-strip" id="home-goal" hidden></section><div id="home-finance" class="home-fin"><p role="status" class="muted">Загружаем…</p></div>
      <section class="card home-card rs-urgent" id="home-residency-top" hidden></section>
      <section class="card home-card wr-home" id="home-waitlist"><div class="section-head"><h2>Лист ожидания</h2></div><p role="status" class="muted">Загружаем…</p></section>
      <section class="card home-card" id="home-kiosk" hidden></section>
      <section class="card home-card refunds-card" id="home-refunds" hidden></section>
      <div id="home-misc"></div>
      <a class="card home-card nt-card" id="home-supplies" href="#/supplies"><span class="muted small">Загружаем…</span></a>
      <a class="card home-card nt-card" id="home-discounts" href="#/discounts"><span class="muted small">Загружаем…</span></a>
      <a class="card home-card nt-card" id="home-residency" href="#/residency" hidden></a>
      <a class="card home-card nt-card" id="home-newtr" href="#/new-trainers"><span class="muted small">Загружаем…</span></a>
      <section class="card home-card"><div class="section-head"><h2 id="home-occ-title">Загрузка залов сегодня</h2></div><div id="home-occupancy"><p role="status" class="muted">Загружаем…</p></div></section>`;}
    function render(s){
      const a=s.attention;
      // ТЗ 17.12.2026: «Требует внимания» is gone from the home page; the rest moves up.
      $('#home-misc').innerHTML=birthdayLine(s.birthdays);
      bindRows($('#home-misc'));
    }
    const load=async()=>{try{const s=await api(scoped(`/dashboard?date=${date}`));if(!alive())return;build();render(s);loadHandover();loadGoal();loadFinance();loadWaitlist();loadRefunds();loadOccupancy();loadNewTrainers();loadLists();ctx.residencyUI?.staffCard($('#home-residency'));}catch(e){if(alive()&&!built)$('#summary').innerHTML=`<div class="error" role="alert">${esc(e.message)}</div>`;}};
    $('#summary-date').onchange=e=>{if(!e.target.value)return;date=e.target.value;ctx.homeDate=date;followsToday=isToday();$('#summary-date-text').textContent=longDay(date);load();};
    // ТЗ 07.12.2026: fresh figures after bookings, payments and refunds; a new calendar day at midnight.
    const timer=setInterval(()=>{if(!alive()||!$('#summary')?.isConnected){clearInterval(timer);return;}if(document.hidden||document.querySelector('dialog[open]'))return;
      if(followsToday&&!isToday()){date=todayKey();ctx.homeDate=date;$('#summary-date').value=date;$('#summary-date-text').textContent=longDay(date);}load();},30000);
    load();
  }
  // ТЗ 17.12.2026: «Цель выручки» window — the month's revenue split by what paid it; the five parts add up to the fact.
  function goalWindow(g){
    const pct=Math.max(0,g.percent||0),w=Math.min(100,pct),st=g.structure||{},fact=g.factMinor||0;
    const monthTitle=cap(new Intl.DateTimeFormat('ru-RU',{month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(`${g.month}-15T12:00:00Z`))).replace(/\s*г\.$/,'');
    const part=(label,v,cls='')=>{const share=fact>0?Math.round(1000*v/fact)/10:0;return `<li class="gw-part${cls}"><div class="gw-row"><span>${label}</span><strong>${money(v,currency)}</strong></div><div class="gw-bar" aria-hidden="true"><span style="width:${Math.min(100,share)}%"></span></div><span class="gw-share">${String(share).replace('.',',')}%</span></li>`;};
    modal('Цель выручки',`<div class="gw">
      <p class="gw-month">${esc(monthTitle)}</p>
      <div class="gw-fact"><span>Факт</span><strong>${money(fact,currency)}</strong></div>
      <div class="gw-plan"><span>Цель</span><span>${g.planMinor==null?'не задана':money(g.planMinor,currency)}</span>${g.planMinor!=null?`<strong>${String(pct).replace('.',',')}%</strong>`:''}</div>
      ${g.planMinor!=null?`<div class="goal-bar gw-goalbar${g.done?' is-done':''}" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(w)}" aria-label="Выполнение цели"><span style="width:${w}%"></span></div>`:''}
      <h3 class="gw-h">Из чего сложилась выручка</h3>
      <ul class="gw-parts">${part('Онлайн-оплаты',st.onlineMinor||0)}${part('Использованные минуты абонементов',st.subscriptionMinor||0)}${part('Наличные',st.cashMinor||0)}${part('Оплата с депозита',st.depositMinor||0)}${part('Завершённые неоплаченные аренды',st.unpaidMinor||0,' is-unpaid')}</ul>
      <div class="gw-foot"><div class="gw-row"><span>Завершённых аренд</span><strong>${g.rentals||0}</strong></div><div class="gw-row muted"><span>Кэшбэк (не входит в выручку)</span><span>${money(g.cashbackMinor||0,currency)}</span></div></div>
      ${g.canEdit?'<a class="secondary gw-edit" href="#/finances" data-close>Изменить цель</a>':''}</div>`);
  }
  // ТЗ 07.12.2026: the waitlist requests a rental can be made for now — cards shared by the home block and its page.
  const readyNotice=e=>e.notice==='noted'?`Тренер уведомлён${e.staffNotedBy?` · отметил(а) ${esc(e.staffNotedBy)}`:''}`:e.notice==='call'?`Тренер ещё не входил в приложение — позвоните${e.trainerPhone?`: <a href="tel:${esc(e.trainerPhone.replace(/[^0-9+]/g,''))}">${esc(e.trainerPhone)}</a>`:''}`:e.notice==='app'?'Тренеру отправлено уведомление в приложении':e.heldBy?`Ждёт очереди. Сейчас время закреплено: ${esc(e.heldBy)}`:'Уведомление не отправлено: место свободно, тренер ещё в очереди';
  const readyList=entries=>entries.length?`<div class="wr-list">${entries.map(e=>`<article class="wr-card${e.status==='offered'?' is-held':''}" data-open="${esc(e.id)}" tabindex="0" role="link" aria-label="Открыть заявку ${esc(e.trainerName)}">
      <div class="wr-top"><strong>${esc(e.trainerName)}${e.trainerPhone4?` · ${esc(e.trainerPhone4)}`:''}</strong><span class="wr-pill">${e.status==='offered'?'Время закреплено':`${e.position}-й в очереди`}</span></div>
      <p class="wr-slot"><b>${esc(e.roomName)}</b> · ${esc(fullDate(e.startsAt,zone))}, ${time(e.startsAt,zone)}–${time(e.endsAt,zone)} · ${esc(hoursText(e.durationMinutes))}</p>
      ${e.freedAt?`<p class="small muted">Зал освободился ${esc(fullDate(e.freedAt,zone))}, ${time(e.freedAt,zone)}</p>`:''}
      <p class="small wr-notice">${readyNotice(e)}</p>
      ${e.canBook?`<div class="wr-actions"><button type="button" class="primary small-button" data-book="${esc(e.id)}">Оформить аренду</button></div>`:''}</article>`).join('')}</div>`
    :'<p class="wr-empty">Нет заявок, доступных для бронирования</p>';
  function bindReady(host,redraw){
    $$('[data-open]',host).forEach(c=>{const go=()=>{location.hash=`#/waitlist/${c.dataset.open}`;};c.onclick=ev=>{if(ev.target.closest('button,a'))return;go();};c.onkeydown=ev=>{if(ev.key==='Enter'&&ev.target===c)go();};});
    $$('[data-book]',host).forEach(b=>b.onclick=async()=>{b.disabled=true;
      // The room is checked again right before the booking form opens (and once more by the booking itself).
      try{const fresh=await api(scoped('/waitlist/ready'));const e=fresh.entries.find(x=>x.id===b.dataset.book);
        if(!e||!e.canBook){toast('Это время уже недоступно — список обновлён.');redraw();return;}
        ctx.openBooking(null,{date:dateKey(e.startsAt,zone),roomCode:e.roomCode,startsAt:e.startsAt,durationMinutes:e.durationMinutes,clientCount:e.clientCount,trainerId:e.trainerId,holder:'trainer',...(e.status==='offered'?{waitlistEntryId:e.id}:{})});}
      catch(error){toast(error.message);}finally{b.disabled=false;}});
  }
  // ТЗ 07.12.2026: «Возвраты» — its own list, opened from «Требует внимания».
  async function refundsPage(container){
    const alive=guard();page(container,'Возвраты','<div id="dp"><p role="status">Загружаем…</p></div>');
    try{const r=await api(scoped('/refunds-due'));if(!alive())return;
      const row=(x,done)=>`<li><button type="button" class="refund-row${x.isNew&&!done?' is-new':''}" data-booking="${esc(x.bookingId)}"><span class="refund-text"><strong>${esc(x.holder||'—')}${x.holderPhone4?` · ${esc(x.holderPhone4)}`:''}${x.isNew&&!done?' <span class="new-dot">новый</span>':''}</strong><span class="small muted">аренда ${esc(fullDate(x.startsAt,zone))}, ${time(x.startsAt,zone)} · ${esc(x.roomName||'')} · отменена ${esc(fullDate(x.cancelledAt,zone))}${done&&x.processedAt?` · оформлено ${esc(fullDate(x.processedAt,zone))}`:''}</span></span><strong class="refund-sum">${done?'✓':money(x.refundDueMinor,currency)}</strong></button></li>`;
      $('#dp').innerHTML=`<section class="card home-card refunds-card">${r.due.length?`<p class="small muted">Отменённые оплаченные аренды — нужно вернуть ${money(r.totalMinor,currency)}. Откройте бронь: «Положить на депозит» или «Отметить возврат».</p><ul class="refund-list">${r.due.map(x=>row(x,false)).join('')}</ul>`:'<p class="small muted">Все возвраты оформлены.</p>'}
        ${r.processed.length?`<details class="history"><summary>Оформлены за 14 дней · ${r.processed.length}</summary><ul class="refund-list">${r.processed.map(x=>row(x,true)).join('')}</ul></details>`:''}</section>`;
      bindRows($('#dp'));}
    catch(e){if(alive())$('#dp').innerHTML=`<div class="error" role="alert">${esc(e.message)}</div>`;}
  }
  // ТЗ 07.12.2026: «Лист ожидания» — only the requests a rental can be made for now, in queue order.
  async function waitlistReady(container){
    const alive=guard();page(container,'Лист ожидания',`<p class="muted wr-lead">Заявки, для которых освободился зал на нужное время. Заявка уходит отсюда, когда аренда оформлена, время снова занято, тренер отказался или время прошло.</p><div id="dp"><p role="status">Загружаем…</p></div><a class="go" href="#/waitlist">Вся очередь листа ожидания</a>`);
    const draw=async()=>{let r;try{r=await api(scoped('/waitlist/ready'));}catch(e){if(alive())$('#dp').innerHTML=`<div class="error" role="alert">${esc(e.message)}</div>`;return;}if(!alive()||!$('#dp'))return;
      const notice=e=>e.notice==='noted'?`Тренер уведомлён${e.staffNotedBy?` · отметил(а) ${esc(e.staffNotedBy)}`:''}`:e.notice==='call'?`Тренер ещё не входил в приложение — позвоните${e.trainerPhone?`: <a href="tel:${esc(e.trainerPhone.replace(/[^0-9+]/g,''))}">${esc(e.trainerPhone)}</a>`:''}`:e.notice==='app'?'Тренеру отправлено уведомление в приложении':e.heldBy?`Ждёт очереди. Сейчас время закреплено: ${esc(e.heldBy)}`:'Уведомление не отправлено: место свободно, тренер ещё в очереди';
      $('#dp').innerHTML=r.entries.length?`<div class="wr-list">${r.entries.map(e=>`<article class="wr-card${e.status==='offered'?' is-held':''}" data-open="${esc(e.id)}" tabindex="0" role="link" aria-label="Открыть заявку ${esc(e.trainerName)}">
          <div class="wr-top"><strong>${esc(e.trainerName)}${e.trainerPhone4?` · ${esc(e.trainerPhone4)}`:''}</strong><span class="wr-pill">${e.status==='offered'?'Время закреплено':`${e.position}-й в очереди`}</span></div>
          <p class="wr-slot"><b>${esc(e.roomName)}</b> · ${esc(fullDate(e.startsAt,zone))}, ${time(e.startsAt,zone)}–${time(e.endsAt,zone)} · ${esc(hoursText(e.durationMinutes))}</p>
          ${e.freedAt?`<p class="small muted">Зал освободился ${esc(fullDate(e.freedAt,zone))}, ${time(e.freedAt,zone)}</p>`:''}
          <p class="small wr-notice">${notice(e)}</p>
          ${e.canBook?`<div class="wr-actions"><button type="button" class="primary small-button" data-book="${esc(e.id)}">Оформить аренду</button></div>`:''}</article>`).join('')}</div>`
        :'<p class="wr-empty">Нет заявок, доступных для бронирования</p>';
      $$('[data-open]').forEach(c=>{const go=()=>{location.hash=`#/waitlist/${c.dataset.open}`;};c.onclick=ev=>{if(ev.target.closest('button,a'))return;go();};c.onkeydown=ev=>{if(ev.key==='Enter'&&ev.target===c)go();};});
      $$('[data-book]').forEach(b=>b.onclick=async()=>{b.disabled=true;
        // The room is checked again right before the booking form opens (and once more by the booking itself).
        try{const fresh=await api(scoped('/waitlist/ready'));const e=fresh.entries.find(x=>x.id===b.dataset.book);
          if(!e||!e.canBook){toast('Это время уже недоступно — список обновлён.');draw();return;}
          ctx.openBooking(null,{date:dateKey(e.startsAt,zone),roomCode:e.roomCode,startsAt:e.startsAt,durationMinutes:e.durationMinutes,clientCount:e.clientCount,trainerId:e.trainerId,holder:'trainer',...(e.status==='offered'?{waitlistEntryId:e.id}:{})});}
        catch(error){toast(error.message);}finally{b.disabled=false;}});};
    draw();
  }
  // ТЗ 07.12.2026: «Новые тренеры» — registrations of a month by date, newest first.
  const visitDay=d=>new Intl.DateTimeFormat('ru-RU',{day:'numeric',month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(`${d}T12:00:00Z`));
  async function newTrainersPage(container){
    const alive=guard();const q=ctx.routeQuery?.get('month');let month=/^\d{4}-\d{2}$/.test(q||'')?q:null;
    container.innerHTML=`<div class="nt"><section class="page-heading nt-head"><div><h1>Новые тренеры</h1></div></section><div id="nt-body"><p role="status" class="muted">Загружаем…</p></div></div>`;
    const shift=(ym,n)=>{const [y,m]=ym.split('-').map(Number),d=new Date(Date.UTC(y,m-1+n,1));return `${d.getUTCFullYear()}-${String(d.getUTCMonth()+1).padStart(2,'0')}`;};
    const initials=n=>{const w=String(n||'').trim().split(/\s+/).filter(x=>/^\p{L}/u.test(x));return ((w[0]?.[0]||'')+(w[1]?.[0]||'')).toUpperCase()||'S';};
    const draw=async()=>{let r;try{r=await api(scoped(`/new-trainers${month?`?month=${month}`:''}`));}catch(e){if(alive())$('#nt-body').innerHTML=`<div class="error" role="alert">${esc(e.message)}</div>`;return;}if(!alive()||!$('#nt-body'))return;
      month=r.month;const today=dateKey(new Date(),zone),yest=addDays(today,-1),groups=new Map();
      for(const t of r.trainers){if(!groups.has(t.date))groups.set(t.date,[]);groups.get(t.date).push(t);}
      const label=d=>`${day(d)}${d===today?' · Сегодня':d===yest?' · Вчера':''}`;
      $('#nt-body').innerHTML=`<section class="nt-sum"><div><span class="nt-month">${esc(cap(monthNom(r.month)))} ${r.month.slice(0,4)}</span><strong>${r.count} ${plural(r.count,'тренер','тренера','тренеров')}</strong><span class="nt-sub">Новые регистрации</span></div>${ico('users','nt-sum-ico')}</section>
        <nav class="nt-months" aria-label="Месяц"><button type="button" class="nt-nav" id="nt-prev" aria-label="Предыдущий месяц">${ico('back')}</button><label class="nt-pick"><span>${esc(cap(monthNom(r.month)))} ${r.month.slice(0,4)}</span><input type="month" id="nt-month" value="${r.month}" max="${r.currentMonth}" aria-label="Выбрать месяц"></label><button type="button" class="nt-nav nt-next" id="nt-next" aria-label="Следующий месяц"${r.month>=r.currentMonth?' disabled':''}>${ico('back')}</button></nav>
        ${r.trainers.length?`<section class="nt-list">${[...groups].map(([d,list])=>`<div class="nt-group"><h2>${esc(label(d))}</h2>${list.map(t=>`<a class="nt-row" href="#/trainers/${esc(t.id)}"><span class="nt-ava">${t.avatar?`<img src="${esc(t.avatar)}" alt="" loading="lazy" decoding="async">`:esc(initials(t.name))}</span><span class="nt-name">${esc(t.name)}<small class="nt-fv">${t.firstVisitOn?`первое посещение ${esc(visitDay(t.firstVisitOn))}`:'ещё не приходил(а)'}</small></span>${ico('chev','ah-chev')}</a>`).join('')}</div>`).join('')}</section>`
          :'<p class="nt-empty">В этом месяце новых регистраций нет.</p>'}`;
      const go=m=>{month=m;history.replaceState(null,'',`#/new-trainers?month=${m}`);draw();};
      $('#nt-prev').onclick=()=>go(shift(month,-1));$('#nt-next').onclick=()=>{if(month<r.currentMonth)go(shift(month,1));};
      $('#nt-month').onchange=e=>{if(/^\d{4}-\d{2}$/.test(e.target.value)&&e.target.value<=r.currentMonth)go(e.target.value);};};
    draw();
  }
  const page=(container,title,body)=>{container.innerHTML=`<section class="page-heading"><div><h1>${esc(title)}</h1></div></section>${body}`;};
  const dateParam=()=>{const d=ctx.routeQuery?.get('date');return /^\d{4}-\d{2}-\d{2}$/.test(d||'')?d:dateKey(new Date(),zone);};
  // «Аренд» → the rentals of that day.
  async function dayBookings(container){
    const alive=guard(),date=dateParam();page(container,`Аренды · ${day(date)}`,'<div id="dp"><p role="status">Загружаем…</p></div>');
    try{const s=await api(scoped(`/dashboard?date=${date}`));if(!alive())return;$('#dp').innerHTML=s.bookings.length?`<section class="card"><ul class="booking-rows">${s.bookings.map(dayRow).join('')}</ul></section>`:'<p class="muted">Аренд нет.</p>';bindRows($('#dp'));}
    catch(e){if(alive())$('#dp').innerHTML=`<div class="error" role="alert">${esc(e.message)}</div>`;}
  }
  // «Оплаты за тренировки» → every payment counted, with trainer, rental and method.
  async function trainingPayments(container){
    const alive=guard(),date=dateParam();page(container,`Оплаты за тренировки · ${day(date)}`,'<div id="dp"><p role="status">Загружаем…</p></div>');
    try{const {trainingPayments:tp}=await api(scoped(`/dashboard?date=${date}`));if(!alive())return;
      $('#dp').innerHTML=`<section class="card training-pay"><div class="tp-head"><span><span class="eyebrow">ИТОГО</span><strong class="tp-total">${money(tp.totalMinor,currency)}</strong><span class="small muted">реальные оплаты за аренды этого дня; кэшбэк, отменённые аренды и пополнения депозита не входят</span></span></div>${tp.byMethod.length?`<div class="tp-methods">${tp.byMethod.map(m=>`<span><span class="muted small">${esc(methodText[m.method]||m.method)}</span><strong>${money(m.amountMinor,currency)}</strong></span>`).join('')}</div>`:''}</section>
        <ol class="usage-list list-card fin-list">${tp.entries.map(e=>`<li><div class="entry-row"><button type="button" class="text-link as-link" data-booking="${esc(e.bookingId)}">${time(e.startsAt,zone)} · ${esc(rooms[e.roomCode]||e.roomCode)}</button><span class="${e.amountMinor>0?'credit':'debit'}">${e.amountMinor>0?'+':'−'}${money(Math.abs(e.amountMinor),currency)}</span></div><div class="small muted">${e.trainerId?`<a class="text-link" href="#/trainers/${esc(e.trainerId)}">${esc(holderOf(e))}</a>`:esc(holderOf(e))} · ${esc(methodText[e.method]||e.method)}${e.entryType==='refund'?' · возврат':''} · ${esc(when(e.createdAt))}</div></li>`).join('')||'<li class="muted">Оплат нет.</li>'}</ol>`;bindRows($('#dp'));}
    catch(e){if(alive())$('#dp').innerHTML=`<div class="error" role="alert">${esc(e.message)}</div>`;}
  }
  // «Долги» → trainers with debts and every unpaid rental.
  async function debtsPage(container){
    const alive=guard();page(container,'Долги','<div id="dp"><p role="status">Загружаем…</p></div>');
    try{const r=await api(scoped('/debts'));if(!alive())return;
      $('#dp').innerHTML=r.bookings.length||r.trainers.length?`<section class="card training-pay"><div class="tp-head"><span><span class="eyebrow">ВСЕГО</span><strong class="tp-total">${money(r.totalMinor,currency)}</strong><span class="small muted">${r.bookings.length} ${plural(r.bookings.length,'аренда не оплачена','аренды не оплачены','аренд не оплачено')} после начала</span></span></div></section>
        <section class="card"><h2 class="card-label">Тренеры</h2><div class="list-card client-list flat">${r.trainers.map(t=>`${t.trainerId?`<a class="client-row" href="#/trainers/${esc(t.trainerId)}">`:'<div class="client-row">'}<span class="client-row-text"><strong>${esc(holderOf(t))}</strong><span class="small muted">${t.count?`${t.count} ${plural(t.count,'аренда','аренды','аренд')}`:''}${t.count&&t.depositDebtMinor?' · ':''}${t.depositDebtMinor?`депозит в минусе на ${money(t.depositDebtMinor,currency)}`:''}</span></span><strong>${money(t.dueMinor,currency)}</strong>${t.trainerId?'<span class="chev">›</span></a>':'</div>'}`).join('')}</div></section>
        <section class="card"><h2 class="card-label">Неоплаченные аренды</h2><ul class="session-lines">${r.bookings.map(b=>`<li><button type="button" class="session-line as-button" data-booking="${esc(b.id)}"><span><strong>${esc(fullDate(b.startsAt,zone))}, ${time(b.startsAt,zone)} · ${esc(rooms[b.roomCode]||b.roomCode)}</strong><span class="small muted">${esc(holderOf(b))}</span></span><span>${money(b.dueMinor,currency)}</span></button></li>`).join('')}</ul></section>`:'<section class="card"><p class="muted">Долгов нет.</p></section>';bindRows($('#dp'));}
    catch(e){if(alive())$('#dp').innerHTML=`<div class="error" role="alert">${esc(e.message)}</div>`;}
  }
  // «Загрузка залов» — a period and a room.
  async function occupancyPage(container){
    const alive=guard(),q=ctx.routeQuery,today=dateKey(new Date(),zone);
    let from=/^\d{4}-\d{2}-\d{2}$/.test(q?.get('from')||'')?q.get('from'):addDays(today,-6),to=/^\d{4}-\d{2}-\d{2}$/.test(q?.get('to')||'')?q.get('to'):today,room='';
    const presets=[['today','Сегодня',today,today],['week','7 дней',addDays(today,-6),today],['month','30 дней',addDays(today,-29),today],['next','Неделя вперёд',today,addDays(today,6)]];
    page(container,'Загрузка залов',`<div class="seg seg-scroll" role="tablist">${presets.map(([k,l])=>`<a role="tab" href="#" data-preset="${k}">${l}</a>`).join('')}</div><div class="fin-grid occ-dates"><label>С<input type="date" id="occ-from" value="${from}"></label><label>По<input type="date" id="occ-to" value="${to}"></label></div><div class="chips occ-rooms"><button type="button" class="chip-option" data-room="" aria-pressed="true">Все залы</button>${ctx.config.rooms.filter(r=>r.active).map(r=>`<button type="button" class="chip-option" data-room="${esc(r.code)}" aria-pressed="false">${esc(r.name)}</button>`).join('')}</div><div id="occ"><p role="status">Загружаем…</p></div>`);
    const mark=()=>$$('[data-preset]').forEach(a=>{const p=presets.find(x=>x[0]===a.dataset.preset);a.setAttribute('aria-selected',String(p[2]===from&&p[3]===to));});
    const load=async()=>{mark();try{const r=await api(scoped(`/occupancy?${new URLSearchParams({from,to,...(room?{room}:{})})}`));if(!alive())return;
      const pct=(m,o)=>o?Math.round(100*m/o):0;
      $('#occ').innerHTML=`<section class="card">${r.rooms.map(x=>`<div class="occupancy"><span>${esc(x.roomName)}</span><div class="meter"><span style="width:${Math.min(100,x.percent)}%"></span></div><strong>${x.percent}%</strong></div><p class="small muted occ-hours">${String(Math.round(x.bookedMinutes/6)/10).replace('.',',')} ч из ${String(Math.round(x.openMinutes/6)/10).replace('.',',')} ч работы</p>`).join('')}</section>
        ${r.days.length>1?`<section class="card"><h2 class="card-label">По дням</h2><div class="occ-days">${r.days.map(d=>{const booked=d.rooms.reduce((n,x)=>n+x.bookedMinutes,0),p=pct(booked,d.openMinutes*d.rooms.length);return `<div class="occ-day" title="${esc(day(d.date))}: ${p}%"><span class="occ-bar"><i style="height:${Math.min(100,p)}%"></i></span><small>${Number(d.date.slice(8))}</small></div>`;}).join('')}</div></section>`:''}`;}
      catch(e){if(alive())$('#occ').innerHTML=`<div class="error" role="alert">${esc(e.message)}</div>`;}};
    $$('[data-preset]').forEach(a=>a.onclick=e=>{e.preventDefault();const p=presets.find(x=>x[0]===a.dataset.preset);from=p[2];to=p[3];$('#occ-from').value=from;$('#occ-to').value=to;load();});
    $('#occ-from').onchange=e=>{from=e.target.value;load();};$('#occ-to').onchange=e=>{to=e.target.value;load();};
    $$('[data-room]',container).forEach(b=>b.onclick=()=>{room=b.dataset.room;$$('[data-room]',container).forEach(x=>x.setAttribute('aria-pressed',String(x===b)));load();});
    load();
  }

  // ---- ТЗ 03.11.2026: клиенты студии ----
  async function studioClients(container){
    const alive=guard();container.innerHTML='<section class="page-heading"><div><h1>Клиенты</h1></div></section><label class="search-field"><span class="sr-only">Поиск клиента</span><input type="search" id="sc-q" placeholder="Имя или телефон"></label><div id="sc-list"><p role="status">Загружаем…</p></div>';
    const load=async q=>{try{const r=await api(scoped(`/registered-clients?${new URLSearchParams(q?{q}:{})}`));if(!alive())return;$('#sc-list').innerHTML=r.clients.length?`<ul class="tpl-rows">${r.clients.map(c=>`<li><a class="tpl-row" href="#/studio-clients/${esc(c.id)}"><strong>${esc(c.name)}${c.phone4?` · ${esc(c.phone4)}`:''}</strong></a></li>`).join('')}</ul>`:'<p class="muted">Никого не нашли.</p>';}catch(e){if(alive())$('#sc-list').innerHTML=`<div class="error" role="alert">${esc(e.message)}</div>`;}};
    let timer;$('#sc-q').oninput=e=>{clearTimeout(timer);timer=setTimeout(()=>load(e.target.value.trim()),250);};load('');
  }
  async function studioClientCard(container,id){
    const alive=guard();container.innerHTML='<p role="status">Загружаем…</p>';
    let r;try{r=await api(scoped(`/registered-clients/${id}`));}catch(e){container.innerHTML=`<div class="error" role="alert">${esc(e.message)}</div>`;return;}if(!alive())return;
    container.innerHTML=`<section class="page-heading"><div><h1>${esc(r.client.name)}</h1>${r.client.phone4?`<p class="muted">Телефон: …${esc(r.client.phone4)}</p>`:''}</div></section><section class="card"><h2 class="card-label">Тренеры клиента</h2>${r.trainers.length?`<ul class="tpl-rows">${r.trainers.map(t=>`<li><a class="tpl-row" href="#/trainers/${esc(t.id)}"><strong>${esc(t.name)}</strong><span class="small muted">${esc(t.directions.join(' · '))}</span><span class="small muted">Занятий: ${t.sessions}${t.lastAt?` · последнее ${esc(fullDate(t.lastAt,zone))}`:''}${t.nextAt?` · ближайшее ${esc(fullDate(t.nextAt,zone))}`:''}</span></a><button type="button" class="secondary small" data-history="${esc(t.id)}">История</button></li>`).join('')}</ul>`:'<p class="muted">Связей с тренерами пока нет.</p>'}</section>`;
    container.insertAdjacentHTML('beforeend','<div id="sc-luchi"></div>');ctx.kiosk?.memberTab($('#sc-luchi'),id);
    $$('[data-history]',container).forEach(b=>b.onclick=async()=>{try{const h=await api(scoped(`/client-pair-history?${new URLSearchParams({trainerId:b.dataset.history,clientId:id})}`));modal('История занятий',h.sessions.length?`<ul class="tpl-rows">${h.sessions.map(s=>`<li><span class="tpl-row"><strong>${esc(when(s.startsAt))}</strong><span class="small muted">${esc(s.roomName)}${s.status==='cancelled'?' · отменено':''}</span></span></li>`).join('')}</ul>`:'<p class="muted">Занятий пока нет.</p>');}catch(e){toast(e.message);}});
  }
  // ---- Тренеры ----
  // 20.10.2026: search by name or phone; «Анна · 4821» everywhere in staff screens.
  const who=t=>`${t.name}${t.phone4?` · ${t.phone4}`:''}`;
  async function trainers(container){
    const alive=guard();let q='',status='active';
    container.innerHTML=`<section class="page-heading chats-heading"><div><h1>Тренеры</h1></div>${caps.teamManage?'<a class="button secondary small-button" href="#/invites">Пригласить</a>':''}</section>
      <div class="clients-tools"><label class="search-field"><span class="sr-only">Поиск тренера</span><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><circle cx="11" cy="11" r="6.5"/><path d="m16 16 4 4"/></svg><input type="search" id="trainer-search" placeholder="Имя, телефон или почта" autocomplete="off" enterkeyhint="search"></label></div>
      <section class="card catalog-share"><h2 class="card-label">Каталог тренеров для клиентов</h2><p class="small muted">Поделитесь ссылкой на каталог, чтобы клиент мог самостоятельно выбрать подходящего тренера</p><div class="action-row"><button type="button" class="primary small-button" id="cat-copy">Скопировать ссылку</button><a class="button secondary small-button" href="/trainers" target="_blank" rel="noopener">Открыть каталог</a>${navigator.share?'<button type="button" class="secondary small-button" id="cat-share">Поделиться</button>':''}</div><div id="dir-queue"></div></section>
      <div class="seg seg-wide" role="tablist" id="trainer-status">${[['active','Активные'],['invited','Приглашённые'],['blocked','Заблокированные'],['all','Все']].map(([k,l],i)=>`<a role="tab" href="#" data-status="${k}" aria-selected="${i===0}">${l}</a>`).join('')}</div>
      <section class="list-card client-list" id="trainer-table"><p class="muted list-empty">Загружаем…</p></section>`;
    const catalogUrl=`${location.origin}/trainers`;
    $('#cat-copy').onclick=async()=>{try{await navigator.clipboard.writeText(catalogUrl);toast('Ссылка скопирована');}catch{toast(catalogUrl);}};
    $('#cat-share')?.addEventListener('click',()=>navigator.share({title:'Тренеры SÕL',url:catalogUrl}).catch(()=>{}));
    const queue=async()=>{try{const r=await api(scoped('/training-directions'));const box=$('#dir-queue');if(!box||!r.pending.length){if(box)box.innerHTML='';return;}
      box.innerHTML=`<h3 class="small">Новые направления на проверку</h3>${r.pending.map(d=>`<div class="dir-pending" data-id="${esc(d.id)}"><span>${esc(d.name)}${d.proposedBy?` <span class="small muted">· ${esc(d.proposedBy)}</span>`:''}</span><select aria-label="Действие"><option value="approve">Добавить в список</option>${r.directions.map(x=>`<option value="${esc(x.id)}">Объединить с «${esc(x.name)}»</option>`).join('')}<option value="reject">Отклонить</option></select><button type="button" class="secondary small">Применить</button></div>`).join('')}`;
      $$('.dir-pending',box).forEach(row=>row.querySelector('button').onclick=async()=>{const v=row.querySelector('select').value,body=v==='approve'||v==='reject'?{action:v}:{action:'merge',intoId:v};try{await api(scoped(`/training-directions/${row.dataset.id}/decision`),{method:'POST',body});queue();}catch(e){toast(e.message);}});}catch{}};queue();
    // Only the latest search may draw: an older answer must not overwrite it.
    let timer,seq=0;const load=async()=>{const n=++seq;try{const r=await api(scoped(`/members?${new URLSearchParams({...(q?{q}:{}),status})}`));if(!alive()||n!==seq)return;
      $('#trainer-table').innerHTML=r.trainers.length?r.trainers.map(t=>`<a class="client-row" href="#/trainers/${esc(t.id)}">${avatarHtml(t.avatar,t.name)}<span class="client-row-text"><strong>${esc(who(t))}</strong><span class="small muted">${t.upcomingBookings?`впереди ${t.upcomingBookings}`:'нет будущих броней'} · депозит ${money(t.depositMinor,currency)}${t.status!=='active'?` · ${STATUS[t.status]}`:''}</span></span><span class="chev" aria-hidden="true">›</span></a>`).join(''):'<p class="muted list-empty">Никого не найдено.</p>';}
      catch(e){if(alive())$('#trainer-table').innerHTML=`<div class="error" role="alert">${esc(e.message)}</div>`;}};
    $('#trainer-search').oninput=e=>{q=e.target.value.trim();clearTimeout(timer);timer=setTimeout(load,250);};
    $$('[data-status]').forEach(a=>a.onclick=e=>{e.preventDefault();status=a.dataset.status;$$('[data-status]').forEach(x=>x.setAttribute('aria-selected',String(x===a)));load();});load();
  }

  // 20.10.2026, §7–8: one detailed card — every operation of the trainer lives here.
  const TABS=[['overview','Обзор'],['clients','Клиенты'],['profile','Анкета'],['wallet','Кошелёк'],['luchi','Лучи'],['bookings','Бронирования'],['residency','Резидентство'],['finance','Финансы'],['subscriptions','Абонементы'],['documents','Документы'],['history','История']];
  // ТЗ 16.11.2026: «Новый тренер» opens a short card — name · 4 digits, the
  // main profile facts — with a way to the full profile.
  async function newTrainer(container,id){
    const alive=guard();container.innerHTML='<p role="status">Загружаем карточку…</p>';
    let t;try{t=(await api(scoped(`/members/${id}`))).trainer;}catch(e){container.innerHTML=`<div class="error" role="alert">${esc(e.message)}</div>`;return;}
    if(!alive())return;
    const tel=(t.phone||'').replace(/[^0-9+]/g,''),day=v=>v?new Intl.DateTimeFormat('ru-RU',{day:'numeric',month:'long',year:'numeric',timeZone:zone}).format(new Date(v)):'—';
    container.innerHTML=`<section class="page-heading"><div><p class="eyebrow">НОВЫЙ ТРЕНЕР</p><h1>${esc(t.name)}${t.phone4?` · ${esc(t.phone4)}`:''}</h1></div></section>
      <section class="card client-head trainer-head">${avatarHtml(t.avatar,t.name,'ava-lg')}<div class="client-contacts">${t.phone?`<a href="tel:${esc(tel)}">${esc(t.phone)}</a>`:'<span class="muted small">телефон не указан</span>'}${t.email&&!/@import\.invalid$/.test(t.email)?`<a href="mailto:${esc(t.email)}">${esc(t.email)}</a>`:''}</div></section>
      <section class="card"><dl class="detail-list"><div><dt>В SÕL с</dt><dd>${esc(day(t.createdAt))}</dd></div><div><dt>Последний вход</dt><dd>${esc(day(t.lastLoginAt))}</dd></div><div><dt>Предстоящие брони</dt><dd>${t.upcomingBookings||0}</dd></div><div><dt>Всего аренд</dt><dd>${t.stats?.bookings||0}</dd></div><div><dt>Депозит · кэшбэк</dt><dd>${money(t.depositMinor||0,ctx.config.currencyCode)} · ${money(t.cashbackMinor||0,ctx.config.currencyCode)}</dd></div></dl></section>
      <div class="card-actions"><a class="button primary" href="#/trainers/${esc(t.id)}">Открыть полный профиль</a><button class="secondary" id="nt-chat">Написать</button></div>`;
    $('#nt-chat').onclick=()=>ctx.startChat(t.id);
  }
  function writeOff(t,total,done){
    modal('Списать долг',`<form id="wo-form"><p>${esc(t.name)} · задолженность <strong>${money(total,currency)}</strong></p><p class="muted small">Для ошибочно начисленного долга. Это не оплата: выручка студии не растёт, исходное начисление остаётся в истории. Сначала списываются самые ранние долги.</p><label>Сумма, ₽<input type="number" name="amount" min="0.01" max="${total/100}" step="0.01" inputmode="decimal" required value="${total/100}"></label><label>Причина<textarea name="reason" rows="2" minlength="3" maxlength="1000" required></textarea></label><div id="wo-error" class="error" hidden></div><div class="dialog-footer"><button type="button" class="secondary" id="wo-cancel">Отмена</button><button type="submit" class="primary">Далее</button></div></form>`);
    $('#wo-cancel').onclick=closeModal;
    $('#wo-form').onsubmit=e=>{e.preventDefault();const f=e.currentTarget,amountMinor=Math.round(Number(f.elements.amount.value)*100),reason=f.elements.reason.value.trim();
      if(!(amountMinor>0)||amountMinor>total){errorBox($('#wo-error'),new Error(`Сумма — от 0,01 до ${money(total,currency)}.`));return;}
      if(reason.length<3){errorBox($('#wo-error'),new Error('Укажите причину — от 3 символов.'));return;}
      const requestKey=key();
      modal('Подтвердите списание',`<p>Списать <strong>${money(amountMinor,currency)}</strong> долга тренера ${esc(t.name)}?</p><p class="muted small">Причина: ${esc(reason)}</p><p class="small">Останется долга: ${money(total-amountMinor,currency)}</p><div id="wo-error2" class="error" hidden></div><div class="dialog-footer"><button type="button" class="secondary" id="wo-back">Назад</button><button type="button" class="primary danger-fill" id="wo-yes">Списать</button></div>`);
      $('#wo-back').onclick=()=>writeOff(t,total,done);
      $('#wo-yes').onclick=async ev=>{ev.currentTarget.disabled=true;try{await api(scoped(`/members/${t.id}/debt-writeoffs`),{method:'POST',body:{requestKey,amountMinor,reason}});closeModal();toast(`Списано ${money(amountMinor,currency)}.`);done?.();}catch(error){ev.currentTarget.disabled=false;errorBox($('#wo-error2'),error);}};
    };
  }
  // ТЗ 18.11.2026: «🎂 Сегодня день рождения у Анны 1771!» — a quiet line, names open the profile.
  // The first name in the genitive (Анна → Анны, Мария → Марии, Олег → Олега); unusual names stay as they are.
  const genitive=n=>{const w=String(n||'').trim().split(/\s+/)[0]||'';if(/^(любовь|нинель|адель)$/i.test(w))return w.slice(0,-1)+'и';if(/[гкхжчшщ]а$/i.test(w))return w.slice(0,-1)+'и';if(/[ая]$/i.test(w))return w.slice(0,-1)+(/я$/i.test(w)||/[иь]а$/i.test(w)?'и':'ы');if(/й$/i.test(w))return w.slice(0,-1)+'я';if(/ь$/i.test(w))return w.slice(0,-1)+'я';if(/[бвгджзклмнпрстфхцчшщ]$/i.test(w))return w+'а';return w;};
  const birthdayLine=list=>list?.length?`<p class="birthday-line">🎂 Сегодня день рождения у ${list.map((b,i)=>`${i&&i===list.length-1?' и ':i?', ':''}<a href="#/trainers/${esc(b.id)}">${esc(genitive(b.name))}${b.phone4?` ${esc(b.phone4)}`:''}</a>`).join('')}!</p>`:'';
  // ТЗ 18.11.2026: «Долг», «Депозит», «Кэшбэк», «Впереди» of a trainer.
  async function trainerSection(container,id,section){
    const alive=guard();container.innerHTML='<p role="status">Загружаем…</p>';
    let t;try{t=(await api(scoped(`/members/${id}`))).trainer;}catch(e){container.innerHTML=`<div class="error" role="alert">${esc(e.message)}</div>`;return;}
    if(!alive())return;
    const TITLE={debt:'Долг',deposit:'Депозит',cashback:'Кэшбэк',upcoming:'Впереди'};
    const head=extra=>`<section class="page-heading"><div><a class="go back-to-profile" href="#/trainers/${esc(t.id)}">‹ ${esc(t.name)}${t.phone4?` · ${esc(t.phone4)}`:''}</a><h1>${TITLE[section]}</h1>${extra||''}</div></section>`;
    const reload=()=>trainerSection(container,id,section),open=b=>b&&ctx.openDetail(b);
    const ent=(e)=>`<li><div class="entry-row"><strong>${esc(e.label)}</strong><span class="${e.amountMinor>0?'credit':'debit'}">${e.amountMinor>0?'+':'−'}${money(Math.abs(e.amountMinor),currency)}</span></div><div class="small muted">${esc(when(e.createdAt))} · остаток ${money(e.balanceAfterMinor,currency)}${e.bookingId?` · <button type="button" class="text-link as-link" data-open="${esc(e.bookingId)}">${esc(e.roomName||'аренда')}${e.bookingStartsAt?`, ${esc(fullDate(e.bookingStartsAt,zone))}`:''}</button>`:''}${e.note?` · ${esc(e.note)}`:''}</div></li>`;
    try{
      if(section==='debt'){
        const r=await api(scoped(`/members/${id}/debt-history`));if(!alive())return;
        const open_=r.items.filter(i=>!i.paid),bookingDebt=open_.reduce((n,i)=>n+i.dueMinor,0);
        container.innerHTML=`${head(`<p class="kpi-value">${money(r.totalMinor,currency)}</p><p class="muted small">Текущая задолженность${r.depositDebtMinor?` · из них минус на депозите ${money(r.depositDebtMinor,currency)}`:''}</p>`)}
          ${caps.managePayments&&r.totalMinor?`<div class="card-actions">${bookingDebt?'<button class="primary" id="debt-pay">Погасить долг</button>':''}<button class="secondary" id="debt-off">Списать долг</button>${r.depositDebtMinor?'<button class="secondary" id="debt-topup">Пополнить депозит</button>':''}</div>`:''}
          <section class="card"><h2 class="card-label">История начислений</h2>${r.items.length?`<ul class="session-lines">${r.items.map(i=>`<li><button type="button" class="session-line as-button" data-open="${esc(i.bookingId)}"><span><strong>${esc(fullDate(i.startsAt,zone))}, ${time(i.startsAt,zone)} · ${esc(i.roomName||'')}</strong><span class="small muted">${esc(i.reason)} · ${money(i.chargeMinor,currency)}${i.writtenOffMinor?` · списано ${money(i.writtenOffMinor,currency)}`:''}${!i.paid&&i.paidMinor?` · оплачено ${money(i.paidMinor,currency)}`:''}</span></span><span class="row-badges"><span class="badge ${i.paid?'payment-paid':'payment-awaiting'}">${i.paid?'Оплачен':`Не оплачен · ${money(i.dueMinor,currency)}`}</span></span></button></li>`).join('')}</ul>`:'<p class="muted small">Начислений не было.</p>'}</section>`;
        $('#debt-pay')?.addEventListener('click',()=>payDebt(t,bookingDebt,reload));
        $('#debt-off')?.addEventListener('click',()=>writeOff(t,r.totalMinor,reload));
        $('#debt-topup')?.addEventListener('click',()=>ctx.walletUI.move({userId:t.id,name:t.name,depositMinor:t.depositMinor},'topup',reload));
      }else if(section==='deposit'||section==='cashback'){
        const w=await api(scoped(`/wallets/${id}`));if(!alive())return;const dep=section==='deposit',entries=w.entries.filter(e=>e.wallet===section);
        container.innerHTML=`${head(`<p class="kpi-value">${money(dep?w.wallet.depositMinor:w.wallet.cashbackMinor,currency)}</p><p class="muted small">${dep?'Текущий баланс депозита':'Доступно кэшбэка'}</p>`)}
          ${caps.managePayments?`<div class="card-actions">${dep?'<button class="primary" id="w-topup">Пополнить депозит</button>':''}<button class="secondary" id="w-adjust">${dep?'Корректировка':'Начислить или скорректировать'}</button></div>`:''}
          <section class="card"><h2 class="card-label">История операций</h2>${entries.length?`<ol class="usage-list wallet-entries">${entries.map(ent).join('')}</ol>`:'<p class="muted small">Операций не было.</p>'}</section>`;
        $('#w-topup')?.addEventListener('click',()=>ctx.walletUI.move({userId:t.id,name:t.name,depositMinor:w.wallet.depositMinor},'topup',reload));
        $('#w-adjust')?.addEventListener('click',()=>adjustWallet(t,section,reload));
      }else{
        let list=[],cursor=null;for(let i=0;i<10;i++){const p=new URLSearchParams({trainerId:id,status:'upcoming',...(cursor?{cursor}:{})});const r=await api(scoped(`/my-bookings?${p}`));list=list.concat(r.bookings);cursor=r.nextCursor;if(!cursor)break;}
        if(!alive())return;list.sort((a,b)=>a.startsAt.localeCompare(b.startsAt));
        container.innerHTML=`${head(`<p class="kpi-value">${list.length}</p><p class="muted small">Предстоящих бронирований</p>`)}<section class="card">${list.length?`<ul class="session-lines">${list.map(b=>`<li><button type="button" class="session-line as-button" data-open="${esc(b.id)}"><span><strong>${esc(fullDate(b.startsAt,zone))}, ${time(b.startsAt,zone)}–${time(b.endsAt,zone)}</strong><span class="small muted">${esc(b.roomName||b.roomCode)} · ${esc(hoursText(b.durationMinutes))} · ${money(b.chargeMinor,currency)}</span></span><span class="row-badges"><span class="badge payment-${esc(b.paymentStatus)}">${esc(paymentText[b.paymentStatus]||b.paymentStatus)}</span></span></button></li>`).join('')}</ul>`:'<p class="muted small">Предстоящих бронирований нет.</p>'}</section>`;
      }
      $$('[data-open]',container).forEach(b=>b.onclick=()=>open(b.dataset.open));
    }catch(e){if(alive())container.innerHTML=`${head()}<div class="error" role="alert">${esc(e.message)}</div>`;}
  }
  function payDebt(t,total,done){
    modal('Погасить долг',`<form id="pd-form"><p>${esc(t.name)} · долг по арендам <strong>${money(total,currency)}</strong></p><p class="muted small">Оплата записывается в аренды по очереди, с самой ранней. Это настоящая оплата: она попадает в выручку.</p><label>Сумма, ₽<input type="number" name="amount" min="0.01" max="${total/100}" step="0.01" inputmode="decimal" required value="${total/100}"></label><label>Способ<select name="method">${[['cash','Наличные'],['card','Карта'],['transfer','Банковский перевод'],['deposit','С депозита'],['cashback','Кэшбэком']].map(([v,l])=>option(v,l)).join('')}</select></label><label id="pd-ref" hidden>Номер или назначение перевода<input name="reference" maxlength="200"></label><label>Комментарий <span class="optional">необязательно</span><input name="note" maxlength="1000"></label><div id="pd-error" class="error" hidden></div><div class="dialog-footer"><button type="button" class="secondary" id="pd-cancel">Отмена</button><button type="submit" class="primary">Записать оплату</button></div></form>`);
    const f=$('#pd-form');f.elements.method.onchange=()=>{const tr=f.elements.method.value==='transfer';$('#pd-ref').hidden=!tr;f.elements.reference.required=tr;};
    $('#pd-cancel').onclick=closeModal;const requestKey=key();
    f.onsubmit=async e=>{e.preventDefault();const amountMinor=Math.round(Number(f.elements.amount.value)*100);if(!(amountMinor>0)||amountMinor>total){errorBox($('#pd-error'),new Error(`Сумма — от 0,01 до ${money(total,currency)}.`));return;}busy(f,true);
      try{await api(scoped(`/members/${t.id}/debt-payments`),{method:'POST',body:{requestKey,amountMinor,method:f.elements.method.value,...(f.elements.reference.value.trim()?{reference:f.elements.reference.value.trim()}:{}),...(f.elements.note.value.trim()?{note:f.elements.note.value.trim()}:{})}});closeModal();toast(`Оплата ${money(amountMinor,currency)} записана.`);done?.();}
      catch(error){errorBox($('#pd-error'),error);}finally{if(f.isConnected)busy(f,false);}};
  }
  function adjustWallet(t,wallet,done){
    const dep=wallet==='deposit';
    modal(dep?'Корректировка депозита':'Кэшбэк: начислить или скорректировать',`<form id="wa-form"><p class="muted small">Ручная корректировка с причиной. ${dep?'Это не оплата и не пополнение: выручка не меняется.':'Кэшбэк не может уйти в минус.'}</p><div class="seg-choice"><label class="check-row"><input type="radio" name="dir" value="1" checked><span>Добавить</span></label><label class="check-row"><input type="radio" name="dir" value="-1"><span>Уменьшить</span></label></div><label>Сумма, ₽<input type="number" name="amount" min="0.01" step="0.01" inputmode="decimal" required></label><label>Причина<textarea name="reason" rows="2" minlength="3" maxlength="1000" required></textarea></label><div id="wa-error" class="error" hidden></div><div class="dialog-footer"><button type="button" class="secondary" id="wa-cancel">Отмена</button><button type="submit" class="primary">Сохранить</button></div></form>`);
    $('#wa-cancel').onclick=closeModal;const requestKey=key();
    $('#wa-form').onsubmit=async e=>{e.preventDefault();const f=e.currentTarget,amount=Math.round(Number(f.elements.amount.value)*100);if(!(amount>0)){errorBox($('#wa-error'),new Error('Укажите сумму.'));return;}busy(f,true);
      try{await api(scoped(`/wallets/${t.id}/adjustments`),{method:'POST',body:{requestKey,wallet,deltaMinor:amount*Number(f.elements.dir.value),reason:f.elements.reason.value.trim()}});closeModal();toast('Сохранено.');done?.();}
      catch(error){errorBox($('#wa-error'),error);}finally{if(f.isConnected)busy(f,false);}};
  }
  async function trainerCard(container,id,tab='overview'){
    const alive=guard();container.innerHTML='<p role="status">Загружаем карточку…</p>';
    let t;try{t=(await api(scoped(`/members/${id}`))).trainer;}catch(e){container.innerHTML=`<div class="error" role="alert">${esc(e.message)}</div>`;return;}
    if(!alive())return;
    const tel=(t.phone||'').replace(/[^0-9+]/g,'');
    container.innerHTML=`<section class="page-heading"><div><h1>${esc(t.name)}</h1></div></section>
      <section class="card client-head trainer-head">${avatarHtml(t.avatar,t.name,'ava-lg')}<div class="client-contacts">${t.phone?`<a href="tel:${esc(tel)}">${esc(t.phone)}</a>`:'<span class="muted small">телефон не указан</span>'}${t.email?`<a href="mailto:${esc(t.email)}">${esc(t.email)}</a>`:''}<span class="small muted">${t.status!=='active'?`${STATUS[t.status]} · `:''}${t.firstVisitOn?`первое посещение ${esc(visitDay(t.firstVisitOn))}`:'посещений ещё не было'} · в приложении с ${esc(fullDate(t.createdAt,zone))}${t.birthDate?` · 🎂 ${esc(new Intl.DateTimeFormat('ru-RU',{day:'numeric',month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(`${t.birthDate}T12:00:00Z`)))}`:''}</span></div></section>
      <div class="card-actions"><button class="primary" id="card-book">Забронировать</button><button class="secondary" id="card-chat">Написать</button>${caps.managePayments?'<button class="secondary" id="card-topup">Пополнить депозит</button>':''}</div>
      <div class="seg seg-scroll" role="tablist">${TABS.map(([k,l])=>`<a role="tab" href="#" data-tab="${k}" aria-selected="${k===tab}">${l}</a>`).join('')}</div><div id="card-tab"></div><div id="card-error" class="error" hidden></div>`;
    $('#card-book').onclick=()=>ctx.openBooking(null,{trainerId:t.id,holder:'trainer'});
    $('#card-chat').onclick=()=>ctx.startChat(t.id);
    const wallet={userId:t.id,name:t.name,depositMinor:t.depositMinor};
    $('#card-topup')?.addEventListener('click',()=>ctx.walletUI.move(wallet,'topup',()=>trainerCard(container,id,'wallet')));
    const list=items=>items.length?`<ul class="session-lines">${items.join('')}</ul>`:'<p class="muted small">Пусто.</p>';
    const bookingLine=b=>`<li><button type="button" class="session-line as-button" data-booking="${esc(b.id)}"><span><strong>${esc(b.roomName||b.roomCode)} · ${esc(fullDate(b.startsAt,zone))}</strong><span class="small muted">${time(b.startsAt,zone)}–${time(b.endsAt,zone)} · ${b.clientCount} кл. · ${money(b.chargeMinor,currency)}</span></span><span class="row-badges"><span class="badge">${statusText[b.status]||''}</span>${b.status!=='cancelled'?`<span class="badge payment-${esc(b.paymentStatus)}">${paymentText[b.paymentStatus]||''}</span>`:''}</span></button></li>`;
    const bind=host=>$$('[data-booking]',host).forEach(b=>b.onclick=()=>ctx.openDetail(b.dataset.booking));
    const tabs={
      luchi:host=>ctx.kiosk.memberTab(host,t.id),
      overview:async host=>{
        const [up,past]=await Promise.all([api(scoped(`/my-bookings?trainerId=${t.id}&status=upcoming`)),api(scoped(`/my-bookings?trainerId=${t.id}&status=past`))]);
        const debts=[...up.bookings,...past.bookings].filter(b=>b.balanceDueMinor>0&&Date.parse(b.startsAt)<=Date.now());
        // ТЗ 18.11.2026: the four blocks open their own screens.
        const kpi=(key,label,value,alert=false)=>`<a class="paper-card kpi kpi-link${alert?' kpi-alert':''}" href="#/trainers/${esc(t.id)}/${key}"><p class="eyebrow">${label}</p><p class="kpi-value">${value}</p><span class="kpi-chev" aria-hidden="true">›</span></a>`;
        host.innerHTML=`<div class="kpi-grid">${kpi('debt','ДОЛГ',money(t.stats.balanceDueMinor,currency),Boolean(t.stats.balanceDueMinor))}${kpi('deposit','ДЕПОЗИТ',money(t.depositMinor,currency))}${kpi('cashback','КЭШБЭК',money(t.cashbackMinor,currency))}${kpi('upcoming','ВПЕРЕДИ',t.upcomingBookings)}</div>
          ${debts.length?`<section class="card"><h2 class="card-label">Задолженности</h2>${list(debts.map(bookingLine))}</section>`:''}
          <section class="card row-card"><a class="row-link" href="#" id="to-profile"><span><strong>Анкета тренера</strong><span class="small muted row-hint">Фото, о себе, опыт, сертификаты</span></span><span class="chev" aria-hidden="true">›</span></a></section>
          ${caps.teamManage?`<section class="card row-card">${t.status==='invited'?'<button type="button" class="row-link" id="card-invite"><span>Ссылка-приглашение</span><span class="chev">›</span></button>':`<button type="button" class="row-link" id="card-recovery"><span>Ссылка восстановления пароля</span><span class="chev">›</span></button><button type="button" class="row-link danger-text" id="card-block"><span>${t.status==='blocked'?'Разблокировать':'Заблокировать'}</span><span class="chev">›</span></button>`}</section>`:''}`;
        bind(host);$('#to-profile').onclick=e=>{e.preventDefault();$('[data-tab="profile"]').click();};
        $('#card-recovery')?.addEventListener('click',async()=>{try{const r=await api(scoped(`/trainers/${t.id}/recovery`),{method:'POST',body:{}});linkModal('Ссылка восстановления',r,'Передайте ссылку только этому тренеру. По ней он задаст новый пароль; ссылка одноразовая.');}catch(e){errorBox($('#card-error'),e);}});
        $('#card-invite')?.addEventListener('click',async()=>{try{const r=await api(scoped(`/trainers/${t.id}/invitation`),{method:'POST',body:{}});linkModal('Личное приглашение',r,'Отправьте ссылку только этому тренеру, например в WhatsApp или Telegram. Прежняя ссылка перестанет действовать.');}catch(e){errorBox($('#card-error'),e);}});
        $('#card-block')?.addEventListener('click',()=>statusModal(t,()=>trainerCard(container,id)));
      },
      residency:async host=>ctx.residencyUI.trainerTab(host,t),
      // ТЗ 27.11.2026: signed documents and the studio key — staff only, the trainer never sees them.
      documents:async host=>{
        const draw=d=>{const k=d.key,day=v=>v?new Intl.DateTimeFormat('ru-RU',{day:'numeric',month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(`${v}T12:00:00Z`)):'',base=`/api/v1${scoped(`/members/${t.id}/documents`)}`;
          host.innerHTML=`<section class="card key-card"><div class="key-head"><div><h2 class="card-label">Ключ от студии</h2><p class="small ${k.hasKey?'':'muted'}">${k.hasKey?`Есть ключ · выдан ${esc(day(k.issuedOn))}`:'Ключа нет'}</p></div>
              <label class="check-row key-toggle"><input type="checkbox" id="key-has"${k.hasKey?' checked':''}><span>Есть ключ от студии</span></label></div>
              <div class="key-date" id="key-date" hidden><label>${k.hasKey?'Дата возврата':'Дата выдачи'}<input type="date" id="key-day" value="${dateKey(new Date(),zone)}"></label><button type="button" class="primary" id="key-save">${k.hasKey?'Ключ возвращён':'Выдать ключ'}</button><button type="button" class="secondary" id="key-cancel">Отмена</button></div>
              ${k.history.length?`<details class="history"><summary>История ключа · ${k.history.length}</summary><ol>${k.history.map(h=>`<li><strong>Выдан ${esc(day(h.issuedOn))}</strong><span>${esc(h.issuedBy)}${h.returnedOn?` · возвращён ${esc(day(h.returnedOn))}${h.returnedBy?`, ${esc(h.returnedBy)}`:''}`:' · сейчас у тренера'}</span></li>`).join('')}</ol></details>`:''}
              <div id="key-error" class="error" hidden></div></section>
            <section class="card"><h2 class="card-label">Документы · ${d.documents.length}</h2><p class="small muted">Подписанные документы тренера: фото или PDF. Видят только администраторы и владелец.</p>
              ${d.documents.length?`<ul class="doc-list">${d.documents.map(x=>`<li class="doc-row"><span class="doc-icon" aria-hidden="true">${x.contentType==='application/pdf'?'PDF':'ФОТО'}</span><span class="doc-text"><a href="${base}/${esc(x.id)}" target="_blank" rel="noopener"><strong>${esc(x.title)}</strong></a><span class="small muted">${esc(fullDate(x.createdAt,zone))} · ${esc(x.createdBy)} · ${Math.max(1,Math.round(x.sizeBytes/1024))} КБ</span></span><a class="text-button" href="${base}/${esc(x.id)}?download=1" download>Скачать</a><button type="button" class="xs-del" data-del-doc="${esc(x.id)}" aria-label="Удалить документ">×</button></li>`).join('')}</ul>`:'<p class="small muted">Документов пока нет.</p>'}
              <form id="doc-form" class="compact-form doc-form"><label>Название<input name="title" maxlength="120" required placeholder="Например: Договор передачи ключа"></label><label>Файл<input name="file" type="file" accept="image/jpeg,image/png,application/pdf" required></label><div id="doc-error" class="error" hidden></div><button class="secondary" type="submit">Добавить документ</button></form></section>`;
          const has=$('#key-has');has.onchange=()=>{$('#key-date').hidden=false;has.disabled=true;};
          $('#key-cancel').onclick=()=>draw(d);
          $('#key-save').onclick=async e=>{e.currentTarget.disabled=true;clearError($('#key-error'));
            try{const r=await api(scoped(`/members/${t.id}/key`),{method:'PUT',body:{has:!k.hasKey,date:$('#key-day').value}});toast(k.hasKey?'Ключ отмечен как возвращённый.':'Ключ выдан.');draw({...d,key:r.key});}
            catch(error){errorBox($('#key-error'),error);e.currentTarget.disabled=false;}};
          $$('[data-del-doc]',host).forEach(b=>b.onclick=async()=>{if(!confirm('Удалить документ?'))return;b.disabled=true;try{draw(await api(scoped(`/members/${t.id}/documents/${b.dataset.delDoc}`),{method:'DELETE'}));toast('Документ удалён.');}catch(e){b.disabled=false;toast(e.message);}});
          $('#doc-form').onsubmit=async e=>{e.preventDefault();const f=e.currentTarget,file=f.elements.file.files[0];clearError($('#doc-error'));
            if(!file)return;if(!['image/jpeg','image/png','application/pdf'].includes(file.type)){errorBox($('#doc-error'),new Error('Загрузите фото (JPEG, PNG) или PDF.'));return;}
            if(file.size>12e6){errorBox($('#doc-error'),new Error('Файл больше 12 МБ.'));return;}
            busy(f,true);try{draw(await uploadFile(scoped(`/members/${t.id}/documents?title=${encodeURIComponent(f.elements.title.value.trim())}`),file));toast('Документ добавлен.');}
            catch(error){errorBox($('#doc-error'),error);if(f.isConnected)busy(f,false);}};};
        draw(await api(scoped(`/members/${t.id}/documents`)));
      },
      // 21.10.2026, §6: everything the trainer filled in, also while hidden from the catalogue.
      profile:async host=>{
        const {profile:p}=await api(scoped(`/trainers/${t.id}/profile`));
        if(!p){host.innerHTML='<section class="card"><p class="muted">Тренер ещё не заполнял анкету.</p></section>';return;}
        const pics=(title,urls)=>urls.length?`<section class="card"><h2 class="card-label">${title} · ${urls.length}</h2><div class="gallery-grid">${urls.map(u=>`<button type="button" class="gallery-item gallery-open" data-full="${esc(u)}"><img src="${esc(u)}" alt="" loading="lazy"></button>`).join('')}</div></section>`:'';
        host.innerHTML=`<section class="card anketa-view">${p.photoUrl?`<button type="button" class="anketa-photo gallery-open" data-full="${esc(p.photoUrl)}"><img src="${esc(p.photoUrl)}" alt="Фото тренера"></button>`:''}<div><h2 class="anketa-name">${esc([p.firstName,p.lastName].filter(Boolean).join(' '))}</h2>${p.experience?`<p class="small"><strong>Опыт:</strong> ${esc(p.experience)}</p>`:''}${p.sessionPriceMinor!=null?`<p class="small"><strong>Стоимость занятия:</strong> ${money(p.sessionPriceMinor,currency)}</p>`:''}${p.headline?`<p class="small muted">${esc(p.headline)}</p>`:''}${p.directions.length?`<div class="chips">${p.directions.map(d=>`<span class="chip-option is-static">${esc(d)}</span>`).join('')}</div>`:''}<p class="small muted">${p.catalogVisible&&!p.studioHidden?'Видна клиентам в каталоге':p.studioHidden?'Скрыта студией из каталога':'Тренер не показывает анкету клиентам'}${p.updatedAt?` · обновлена ${esc(fullDate(p.updatedAt,zone))}`:''}</p></div></section>
          ${p.about?`<section class="card"><h2 class="card-label">О себе</h2><div class="anketa-about">${esc(p.about).replace(/\n/g,'<br>')}</div></section>`:''}
          ${pics('Образование и сертификаты',p.certificateUrls)}${pics('Фотографии',p.portfolioUrls)}
          <section class="card catalog-card" id="card-anketa"></section>`;
        ctx.trainerClients?.moderation($('#card-anketa'),t.id);
        $('#card-anketa').insertAdjacentHTML('afterend',`<section class="card"><div class="action-row"><button type="button" class="secondary small-button" id="copy-trainer-link">Скопировать ссылку на анкету</button><a class="button secondary small-button" href="/trainers/${esc(t.id)}" target="_blank" rel="noopener">Открыть анкету</a></div></section>`);
        $('#copy-trainer-link').onclick=async()=>{const url=`${location.origin}/trainers/${t.id}`;try{await navigator.clipboard.writeText(url);toast('Ссылка скопирована');}catch{toast(url);}};
        $$('.gallery-open',host).forEach(b=>b.onclick=()=>modal('Просмотр',`<div class="photo-full"><img src="${esc(b.dataset.full)}" alt=""></div>`,{wide:true}));
      },
      // ТЗ 03.11.2026 §2.1: «Клиенты тренера».
      clients:async host=>{
        const r=await api(scoped(`/trainers/${t.id}/client-links`));
        host.innerHTML=`<section class="card"><h2 class="card-label">Клиенты тренера</h2><p class="small muted">Всего привязанных клиентов: ${r.total} · активных за 30 дней: ${r.active30}</p><label class="search-field"><span class="sr-only">Привязать клиента</span><input type="search" id="link-q" placeholder="+ Привязать клиента: имя или телефон"></label><div id="link-found"></div>${r.clients.length?`<ul class="tpl-rows">${r.clients.map(c=>`<li><a class="tpl-row" href="#/studio-clients/${esc(c.id)}"><strong>${esc(c.name)}${c.phone4?` · ${esc(c.phone4)}`:''}</strong><span class="small muted">Занятий: ${c.sessions}${c.lastAt?` · последнее ${esc(fullDate(c.lastAt,zone))}`:''}${c.nextAt?` · ближайшее ${esc(fullDate(c.nextAt,zone))}`:''}</span></a><button type="button" class="text-button small" data-unlink="${esc(c.id)}">Отвязать</button></li>`).join('')}</ul>`:'<p class="muted">Клиентов пока нет.</p>'}</section>`;
        const again=()=>trainerCard(container,id,'clients');
        $$('[data-unlink]',host).forEach(b=>b.onclick=async()=>{try{await api(scoped(`/trainers/${t.id}/client-links/remove`),{method:'POST',body:{clientId:b.dataset.unlink}});again();}catch(e){toast(e.message);}});
        let timer;$('#link-q').oninput=e=>{clearTimeout(timer);const q=e.target.value.trim();timer=setTimeout(async()=>{if(q.length<2)return;try{const res=await api(scoped(`/registered-clients?${new URLSearchParams({q})}`)),box=$('#link-found');box.innerHTML=res.clients.map(c=>`<button type="button" class="tp-result" data-link="${esc(c.id)}">${esc(c.name)}${c.phone4?` · ${esc(c.phone4)}`:''}</button>`).join('')||'<p class="small muted">Никого не нашли.</p>';$$('[data-link]',box).forEach(b=>b.onclick=async()=>{try{await api(scoped(`/trainers/${t.id}/client-links`),{method:'POST',body:{clientId:b.dataset.link}});again();}catch(err){toast(err.message);}});}catch{}},250);};
      },
      wallet:async host=>{
        const r=await api(scoped(`/wallets/${t.id}`));
        host.innerHTML=`<div class="wallet-pair"><section class="card"><p class="eyebrow">ДЕПОЗИТ</p><p class="kpi-value">${money(r.wallet.depositMinor,currency)}</p><div class="action-row">${caps.managePayments?'<button class="primary small-button" id="w-topup">Пополнить</button><button class="secondary small-button" id="w-out">Выдать</button>':''}</div></section><section class="card"><p class="eyebrow">КЭШБЭК</p><p class="kpi-value">${money(r.wallet.cashbackMinor,currency)}</p><p class="small muted">начисляется с оплаченных аренд</p></section></div>
          <section class="card"><h2 class="card-label">Пополнения, списания и возвраты</h2>${ctx.walletUI.entryList(r.entries)}</section>`;
        const w={userId:t.id,name:t.name,depositMinor:r.wallet.depositMinor},again=()=>trainerCard(container,id,'wallet');
        $('#w-topup')?.addEventListener('click',()=>ctx.walletUI.move(w,'topup',again));$('#w-out')?.addEventListener('click',()=>ctx.walletUI.move(w,'withdraw',again));
      },
      bookings:async host=>{
        const [up,past,cancelled]=await Promise.all(['upcoming','past','cancelled'].map(st=>api(scoped(`/my-bookings?trainerId=${t.id}&status=${st}`))));
        // ТЗ 21.11.2026: nearest first — upcoming by start time, finished and cancelled from the most recent.
        const asc=(x,y)=>x.startsAt.localeCompare(y.startsAt),desc=(x,y)=>y.startsAt.localeCompare(x.startsAt);
        const now=Date.now(),current=up.bookings.filter(b=>Date.parse(b.startsAt)<=now).sort(asc),future=up.bookings.filter(b=>Date.parse(b.startsAt)>now).sort(asc);past.bookings.sort(desc);cancelled.bookings.sort(desc);
        host.innerHTML=[['Текущие',current],['Будущие',future],['Завершённые',past.bookings],['Отменённые',cancelled.bookings]].filter(([,l])=>l.length).map(([title,l])=>`<section class="card"><h2 class="card-label">${title} · ${l.length}</h2>${list(l.map(bookingLine))}</section>`).join('')||'<p class="muted">Бронирований нет.</p>';
        bind(host);
      },
      finance:async host=>{
        const [pay,up,past,wo,card]=await Promise.all([api(scoped(`/payment-history?trainerId=${t.id}`)),api(scoped(`/my-bookings?trainerId=${t.id}&status=upcoming`)),api(scoped(`/my-bookings?trainerId=${t.id}&status=past`)),api(scoped(`/members/${t.id}/debt-writeoffs`)).catch(()=>({writeoffs:[]})),api(scoped(`/members/${t.id}`)).catch(()=>({trainer:t}))]);
        // A debt is what is still unpaid after the start; later rentals are only «к оплате».
        const all=[...up.bookings,...past.bookings],now=Date.now(),unpaid=all.filter(b=>b.balanceDueMinor>0),debts=unpaid.filter(b=>Date.parse(b.startsAt)<=now),due=unpaid.filter(b=>Date.parse(b.startsAt)>now),discounts=all.filter(b=>b.discountMinor>0);
        const sum=l=>money(l.reduce((n,b)=>n+b.balanceDueMinor,0),currency);
        // ТЗ 17.11.2026: «Списать долг» — a debt charged by mistake, whole or part, with a reason.
        const depositDebt=Math.max(0,-(card.trainer?.depositMinor||0)),debtTotal=debts.reduce((n,b)=>n+b.balanceDueMinor,0)+depositDebt;
        host.innerHTML=`${debtTotal?`<section class="card"><div class="card-head-row"><h2 class="card-label">Задолженность · ${money(debtTotal,currency)}</h2>${caps.managePayments?'<button type="button" class="secondary small-button" id="debt-writeoff">Списать долг</button>':''}</div>${depositDebt?`<p class="small muted">Из них минус на депозите: ${money(depositDebt,currency)}</p>`:''}${list(debts.map(bookingLine))}</section>`:''}${due.length?`<section class="card"><h2 class="card-label">Ожидают оплаты · ${sum(due)}</h2>${list(due.map(bookingLine))}</section>`:''}
          <section class="card"><h2 class="card-label">Оплаты и возвраты</h2>${pay.payments.length?`<ol class="usage-list wallet-entries">${pay.payments.map(p=>`<li><div class="entry-row"><strong>${p.entryType==='payment'?'Оплата':'Возврат'} · ${esc(p.kind==='booking'?`аренда ${p.title}`:`абонемент ${p.title}`)}</strong><span class="${p.entryType==='payment'?'credit':'debit'}">${p.entryType==='payment'?'+':'−'}${money(p.amountMinor,currency)}</span></div><div class="small muted">${esc(methodText[p.method]||p.method)} · ${esc(when(p.createdAt))}</div></li>`).join('')}</ol>`:'<p class="muted small">Оплат не было.</p>'}</section>
          ${wo.writeoffs.length?`<section class="card"><h2 class="card-label">Списания долга</h2><ol class="usage-list wallet-entries">${wo.writeoffs.map(w=>`<li><div class="entry-row"><strong>Долг списан</strong><span>${money(w.amountMinor,currency)}</span></div><div class="small muted">${esc(w.reason)} · ${esc(w.actorName)} · ${esc(when(w.createdAt))}</div></li>`).join('')}</ol></section>`:''}
          ${discounts.length?`<section class="card"><h2 class="card-label">Скидки</h2>${list(discounts.map(b=>`<li><button type="button" class="session-line as-button" data-booking="${esc(b.id)}"><span><strong>${esc(b.roomName||b.roomCode)} · ${esc(fullDate(b.startsAt,zone))}</strong></span><span>−${money(b.discountMinor,currency)}</span></button></li>`))}</section>`:''}`;
        $('#debt-writeoff')?.addEventListener('click',()=>writeOff(t,debtTotal,()=>show('finance')));
        bind(host);
      },
      subscriptions:async host=>{
        // ТЗ 17.12.2026: the same subscriptions as in the registry (one id), split the same way; «Все абонементы тренера» opens it filtered.
        const r=await api(scoped(`/trainer-subscriptions?trainerId=${t.id}`));
        const live=r.subscriptions.filter(s=>tabOf(s)!=='archive'),done=r.subscriptions.filter(s=>tabOf(s)==='archive');
        const LC={active:'Действует',scheduled:'Начнётся позже',frozen:'Заморожен',pending:'Ожидает оплаты',expired:'Истёк',cancelled:'Отменён',deleted:'Удалён'};
        const num=s=>`№ ${String(s.number||'').padStart(6,'0')}`;
        const line=s=>{const lc=s.lifecycle||s.status,fr=(s.freezes||[]).find(f=>f.endsOn>=dateKey(new Date(),zone));
          return `<li class="session-line as-button sub-line" role="button" tabindex="0" data-sub="${esc(s.id)}"><span><strong>${esc(s.name)} <span class="muted">${esc(num(s))}</span></strong>
          <span class="small muted">${s.notStarted?'срок — с первого посещения':`${esc(day(s.startsOn))} — ${esc(day(s.expiresOn))}`}${fr?` · заморозка ${esc(day(fr.startsOn))} — ${esc(day(fr.endsOn))}`:s.freezeDaysTotal?` · заморозка: осталось ${s.freezeDaysLeft} из ${s.freezeDaysTotal} дн.`:''}</span>
          <span class="small muted">${esc(paymentText[s.paymentStatus]||'')}${s.balanceDueMinor>0?` · долг ${money(s.balanceDueMinor,currency)}`:''}</span></span>
          <span class="sub-line-side"><span class="tl-chip">${esc(LC[lc]||lc)}</span><span class="small">${s.hoursOut?'часы закончились':`осталось ${esc(hoursText(s.remainingMinutes))}`}</span></span></li>`;};
        host.innerHTML=`<section class="card"><h2 class="card-label">Действующие</h2>${list(live.map(line))}</section>${done.length?`<section class="card"><h2 class="card-label">Архив</h2>${list(done.map(line))}</section>`:''}<button type="button" class="secondary" id="sub-all">Все абонементы тренера</button>`;
        $$('[data-sub]',host).forEach(el=>{const go=()=>ctx.openSubscription?.(el.dataset.sub,()=>show('subscriptions'));el.onclick=go;el.onkeydown=e=>{if(e.key==='Enter')go();};});
        $('#sub-all').onclick=()=>{if(ctx.subscriptionsUI?.openForTrainer)ctx.subscriptionsUI.openForTrainer(t.id);else location.hash='#/subscriptions';};
      },
      history:async host=>{
        // ТЗ 17.12.2026: «Бронирования» (each rental with its own timeline) and «Другие действия»; the note stays on top.
        const r=await api(scoped(`/members/${t.id}/timeline`));
        host.innerHTML=`<section class="card"><form id="staff-note"><label><span class="card-label">Комментарий о тренере</span><textarea name="note" rows="3" maxlength="2000" placeholder="Видят только сотрудники студии">${esc(t.staffNote||'')}</textarea></label><div class="action-row"><button class="secondary small-button" type="submit">Сохранить</button></div></form></section>
          <div class="seg th-seg" role="tablist"><a role="tab" href="#" data-th="bookings" aria-selected="true">Бронирования</a><a role="tab" href="#" data-th="other" aria-selected="false">Другие действия</a></div><div id="th-body"></div>`;
        $('#staff-note').onsubmit=async e=>{e.preventDefault();const f=e.currentTarget;busy(f,true);try{const x=await api(scoped(`/members/${t.id}/note`),{method:'PUT',body:{note:f.elements.note.value}});t.staffNote=x.note;toast('Комментарий сохранён.');}catch(error){errorBox($('#card-error'),error);}finally{if(f.isConnected)busy(f,false);}};
        const draw=k=>{$$('[data-th]',host).forEach(a=>a.setAttribute('aria-selected',String(a.dataset.th===k)));$('#th-body').innerHTML=k==='bookings'?timelineBookings(r):timelineOther(r);bindRows($('#th-body'));};
        $$('[data-th]',host).forEach(a=>a.onclick=e=>{e.preventDefault();draw(a.dataset.th);});draw('bookings');
      }};
    const show=async name=>{const host=$('#card-tab');host.innerHTML='<p role="status" class="muted">Загружаем…</p>';try{await tabs[name](host);}catch(e){host.innerHTML=`<div class="error" role="alert">${esc(e.message)}</div>`;}};
    $$('[data-tab]').forEach(b=>b.onclick=e=>{e.preventDefault();$$('[data-tab]').forEach(x=>x.setAttribute('aria-selected',String(x===b)));show(b.dataset.tab);});show(tab);
  }
  // ---- ТЗ 17.12.2026: «История» тренера ----
  const tlFmt=createAuditFormat(zone);
  const ROLE_WORD={trainer:'Тренер',administrator:'Админ',owner:'Владелец',system:'Система'};
  const tlWho=a=>a.role==='system'?'Система':`${ROLE_WORD[a.role]||''} · ${a.name}`;
  const tlWhen=v=>new Intl.DateTimeFormat('ru-RU',{timeZone:zone,day:'numeric',month:'long',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date(v));
  const tlDay=k=>cap(new Intl.DateTimeFormat('ru-RU',{weekday:'long',day:'numeric',month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(`${k}T12:00:00Z`)));
  const hoursBefore=(start,at)=>{const m=Math.round((Date.parse(start)-Date.parse(at))/60000);if(m<=0)return 'после начала';if(m<60)return `за ${m} мин до начала`;const h=Math.floor(m/60),d=Math.floor(h/24);return d>=2?`за ${d} ${plural(d,'день','дня','дней')} до начала`:`за ${h} ${plural(h,'час','часа','часов')} до начала`;};
  const diffLines=rows=>rows.length?`<dl class="tl-diff">${rows.map(x=>`<div><dt>${esc(x.label)}</dt><dd>${'was' in x?`<s>${esc(x.was||'—')}</s> <b class="tl-new">${esc(x.now||'—')}</b>`:esc(x.now)}</dd></div>`).join('')}</dl>`:'';
  function bookingEvent(e){
    const b=e.before||{},a=e.after||{},changed=k=>k in b&&k in a&&JSON.stringify(b[k])!==JSON.stringify(a[k]);
    let title=e.label||'Изменение',extra='',keys=null;
    if(e.action==='booking.created')title='Бронирование создано';
    else if(e.action==='booking.updated'){title=changed('startsAt')?'Перенос':changed('roomName')||changed('roomCode')?'Смена зала':changed('discountMinor')?'Скидка':'Изменение брони';}
    else if(e.action==='booking.payment'){const sub=a.subscription&&!b.subscription;title=sub?'Оплата абонементом':'Оплата';
      const paid=(a.paidMinor||0)-(b.paidMinor||0);if(paid>0)extra=`<p class="tl-sum">${money(paid,currency)}${sub&&a.subscription?.name?` · ${esc(a.subscription.name)}`:''}</p>`;keys=['paymentStatus','paidMinor','balanceDueMinor'];}
    else if(e.action==='booking.cancelled'){title='Отмена';const reason=a.cancellationReason||b.cancellationReason;
      extra=`<p class="tl-sum">${esc(hoursBefore(b.startsAt||a.startsAt,e.createdAt))}${reason?` · ${esc(reason)}`:''}</p>${(a.chargeMinor||0)>0?`<p class="tl-sum">Удержание: ${money(a.chargeMinor,currency)}</p>`:''}`;keys=['refundDueMinor'];}
    else if(e.action==='booking.refund'){title='Возврат';keys=['refundDueMinor','paidMinor','paymentStatus'];}
    else if(e.action==='booking.no_show')title='Неявка';
    else if(e.action==='booking.completed')title='Аренда завершена';
    const rows=e.action==='booking.created'||e.action==='booking.completed'?[]:tlFmt.changes(b,a).filter(x=>!keys||keys.some(k=>tlFmt.changes({[k]:b[k]},{[k]:a[k]}).some(y=>y.label===x.label)));
    return `<li class="tl-ev"><span class="tl-dot" aria-hidden="true"></span><div class="tl-ev-body"><div class="tl-ev-head"><strong>${esc(title)}</strong><span class="small muted">${esc(tlWhen(e.createdAt))}</span></div><p class="small muted">${esc(tlWho(e.actor))}</p>${extra}${diffLines(rows)}</div></li>`;
  }
  function timelineBookings(r){
    if(!r.bookings.length)return '<p class="muted small th-empty">Бронирований нет.</p>';
    const days=new Map();for(const b of r.bookings){const k=dateKey(b.startsAt,zone);if(!days.has(k))days.set(k,[]);days.get(k).push(b);}
    const keys=[...days.keys()].sort().reverse();
    const pay={paid:'Оплачено',partial:'Частично оплачено',unpaid:'Не оплачено',refund_due:'К возврату',refunded:'Возвращено'};
    const card=b=>{const price=b.chargeMinor??b.amountMinor;
      return `<details class="tl-card status-${esc(b.status)}"><summary><div class="tl-sum-top"><strong>${esc(b.roomName||b.roomCode)}</strong><span>${time(b.startsAt,zone)}–${time(b.endsAt,zone)}</span></div>
        <div class="tl-sum-meta"><span>${esc(hoursText(b.durationMinutes))}</span><span>${b.clientCount} ${plural(b.clientCount,'клиент','клиента','клиентов')}</span><span>${b.discountMinor>0?`<s class="muted">${money(price+b.discountMinor,currency)}</s> `:''}${money(price,currency)}</span>${b.giftDiscount?`<b class="gift-badge"><span class="gb-word">Скидка </span>${b.giftDiscount.percent}%</b>`:''}</div>
        <div class="tl-chips"><span class="tl-chip">${esc(statusText[b.status]||b.status)}</span>${b.status==='cancelled'&&!b.paidMinor?'':`<span class="tl-chip ${b.paymentStatus==='paid'?'is-ok':['awaiting','partial'].includes(b.paymentStatus)?'is-warn':''}">${esc(paymentText[b.paymentStatus]||'')}</span>`}</div></summary>
        <ol class="tl-list">${b.events.slice().sort((x,y)=>Date.parse(y.createdAt)-Date.parse(x.createdAt)).map(bookingEvent).join('')||'<li class="small muted">Записей нет.</li>'}</ol>
        <button type="button" class="text-button small" data-booking="${esc(b.id)}">Открыть бронь</button></details>`;};
    return `${keys.map(k=>`<section class="tl-day"><h3 class="tl-day-title">${esc(tlDay(k))}</h3>${days.get(k).sort((x,y)=>Date.parse(x.startsAt)-Date.parse(y.startsAt)).map(card).join('')}</section>`).join('')}${r.truncated?'<p class="small muted">Показаны последние 400 бронирований.</p>':''}`;
  }
  function otherEvent(e){
    return `<li class="tl-ev"><span class="tl-dot" aria-hidden="true"></span><div class="tl-ev-body"><div class="tl-ev-head"><strong>${esc(e.label||'Действие')}</strong><span class="small muted">${time(e.createdAt,zone)}</span></div><p class="small muted">${esc(tlWho(e.actor))}</p>${diffLines(tlFmt.changes(e.before,e.after))}</div></li>`;
  }
  function timelineOther(r){
    const group=list=>{const days=new Map();for(const e of list){const k=dateKey(e.createdAt,zone);if(!days.has(k))days.set(k,[]);days.get(k).push(e);}
      return [...days.keys()].sort().reverse().map(k=>`<section class="tl-day"><h3 class="tl-day-title">${esc(tlDay(k))}</h3><ol class="tl-list card">${days.get(k).map(otherEvent).join('')}</ol></section>`).join('');};
    return `${r.other.length?group(r.other):'<p class="muted small th-empty">Других действий нет.</p>'}
      ${r.archive.length?`<details class="history tl-archive"><summary>Архив действий · ${r.archive.length}</summary>${group(r.archive.map(e=>({...e,label:e.label||'Запись старого формата'})))}</details>`:''}`;
  }
  function linkModal(title,r,hint){
    modal(title,`<p>${esc(hint)} Действует до ${esc(new Intl.DateTimeFormat('ru-RU',{dateStyle:'medium',timeStyle:'short',timeZone:zone}).format(new Date(r.expiresAt)))}.</p><label>Ссылка<input id="link-url" readonly value="${esc(r.url)}"></label><div class="dialog-footer"><button class="primary" id="link-copy">Скопировать</button></div>`);
    $('#link-copy').onclick=async()=>{try{await navigator.clipboard.writeText(r.url);toast('Ссылка скопирована.');}catch{$('#link-url').select();toast('Скопируйте выделенную ссылку.');}};
  }
  function statusModal(member,after){
    const block=member.status!=='blocked';
    modal(block?'Заблокировать аккаунт':'Разблокировать аккаунт',`<form id="status-form"><p>${esc(member.name)}</p><p class="notice">${block?'Все входы на устройствах завершатся сразу. Будущие брони не отменяются автоматически — решите по ним отдельно.':'Сотрудник или тренер снова сможет войти.'}</p><label>Причина<textarea name="reason" required minlength="3" maxlength="500" rows="2"></textarea></label><div id="status-error" class="error" hidden></div><div class="dialog-footer"><button class="primary ${block?'danger-fill':''}" type="submit">${block?'Заблокировать':'Разблокировать'}</button></div></form>`);
    $('#status-form').onsubmit=async e=>{e.preventDefault();const f=e.currentTarget;busy(f,true);try{await api(scoped(`/members/${member.id}/status`),{method:'POST',body:{status:block?'blocked':'active',reason:f.elements.reason.value.trim()}});closeModal();toast(block?'Аккаунт заблокирован.':'Аккаунт разблокирован.');after();}catch(error){errorBox($('#status-error'),error);}finally{if(f.isConnected)busy(f,false);}};
  }

  // ---- Платежи ----
  async function finance(container){
    // 21.10.2026: «Получено» on the home page opens the payments of that day.
    const asked=ctx.routeQuery?.get('date'),picked=/^\d{4}-\d{2}-\d{2}$/.test(asked||'')?asked:null;
    const alive=guard(),today=dateKey(new Date(),zone);let range={from:picked||today,to:picked||today},filters={method:'',kind:''},cursor=null;
    const presets=[['today','Сегодня',today,today],['yesterday','Вчера',addDays(today,-1),addDays(today,-1)],['week','7 дней',addDays(today,-6),today],...(caps.financeRead?[['month','30 дней',addDays(today,-29),today]]:[])];
    container.innerHTML=`<section class="page-heading"><div><h1>Платежи</h1><p class="muted">${caps.financeRead?'Все поступления и возвраты: аренда, абонементы, депозиты.':'Оперативные данные за последние 7 дней.'}</p></div></section><div class="segmented" role="tablist">${presets.map(([k,l,f,t])=>`<button role="tab" data-preset="${k}" aria-selected="${f===range.from&&t===range.to}">${l}</button>`).join('')}</div><details class="bk-more fin-filters"><summary>Период и фильтры</summary><div class="fin-grid">${caps.financeRead?`<label>С<input type="date" id="fin-from" value="${range.from}"></label><label>По<input type="date" id="fin-to" value="${range.to}"></label>`:''}<label>Способ<select id="fin-method">${option('','Все способы')}${Object.entries(methodText).map(([k,v])=>option(k,v)).join('')}</select></label><label>Тип<select id="fin-kind">${option('','Всё')}${option('booking','Аренда')}${option('subscription','Абонементы')}${option('deposit','Депозит')}</select></label></div></details><div id="fin-totals" class="kpi-grid"></div><ol class="usage-list wallet-entries list-card fin-list" id="fin-list"></ol><p id="fin-status" role="status" class="muted"></p><button class="secondary" id="fin-more" hidden>Показать ещё</button>`;
    const load=async reset=>{if(reset){cursor=null;$('#fin-list').innerHTML='';}$('#fin-status').textContent='Загружаем…';
      try{const params=new URLSearchParams({from:range.from,to:range.to,...(filters.method?{method:filters.method}:{}),...(filters.kind?{kind:filters.kind}:{}),...(cursor?{cursor}:{})});
        const r=await api(scoped(`/payments-journal?${params}`));if(!alive())return;
        if(reset){const net=r.totals.reduce((n,t)=>n+t.netMinor,0);$('#fin-totals').innerHTML=`<section class="paper-card kpi"><p class="eyebrow">ИТОГО</p><p class="kpi-value">${money(net,currency)}</p><p class="small muted">поступления минус возвраты</p></section>${r.totals.map(t=>`<section class="paper-card kpi"><p class="eyebrow">${esc((methodText[t.method]||t.method).toUpperCase())}</p><p class="kpi-value">${money(t.netMinor,currency)}</p><p class="small muted">получено ${money(t.receivedMinor,currency)}${t.refundedMinor?` · возвращено ${money(t.refundedMinor,currency)}`:''}</p></section>`).join('')}`;}
        $('#fin-list').insertAdjacentHTML('beforeend',r.entries.map(p=>`<li><div class="entry-row"><strong>${p.entryType==='payment'?'Поступление':'Возврат'} · ${esc(p.title)}</strong><span class="${p.entryType==='payment'?'credit':'debit'}">${p.entryType==='payment'?'+':'−'}${money(p.amountMinor,currency)}</span></div><div class="small muted">${p.trainerId?`<a class="text-link" href="#/trainers/${esc(p.trainerId)}">${esc(p.holder||'')}${p.holderPhone4?` · ${esc(p.holderPhone4)}`:''}</a>`:esc(p.holder||'')} · ${esc(methodText[p.method]||p.method)}${p.reference?` · ${esc(p.reference)}`:''} · ${esc(when(p.createdAt))}</div></li>`).join(''));
        cursor=r.nextCursor;$('#fin-more').hidden=!cursor;$('#fin-status').textContent=$('#fin-list').children.length?'':'За период движений нет.';}
      catch(e){if(alive())$('#fin-status').textContent=e.message;}};
    $$('[data-preset]').forEach(b=>b.onclick=()=>{const p=presets.find(x=>x[0]===b.dataset.preset);range={from:p[2],to:p[3]};$$('[data-preset]').forEach(x=>x.setAttribute('aria-selected',String(x===b)));if($('#fin-from')){$('#fin-from').value=range.from;$('#fin-to').value=range.to;}load(true);});
    for(const id of ['fin-from','fin-to'])$('#'+id)?.addEventListener('change',()=>{range={from:$('#fin-from').value,to:$('#fin-to').value};$$('[data-preset]').forEach(x=>x.setAttribute('aria-selected','false'));load(true);});
    $('#fin-method').onchange=e=>{filters.method=e.target.value;load(true);};$('#fin-kind').onchange=e=>{filters.kind=e.target.value;load(true);};$('#fin-more').onclick=()=>load(false);load(true);
  }

  // ---- Журнал действий ----
  async function audit(container){
    const alive=guard();const today=dateKey(new Date(),zone);let cursor=null,filters={from:today,to:today};
    let actors=[];try{actors=caps.permissionManage?(await api(scoped('/staff'))).staff:[];}catch{}
    container.innerHTML=`<section class="page-heading"><div><p class="eyebrow">БЕЗОПАСНОСТЬ</p><h1>Журнал действий</h1><p class="muted">Кто, когда и что изменил. По умолчанию — текущий день.</p></div></section><div class="subscription-filters audit-filters"><label>С<input type="date" id="audit-from" value="${today}"></label><label>По<input type="date" id="audit-to" value="${today}"></label><label>Администратор<select id="audit-actor">${option('','Все')}${actors.map(a=>option(a.id,a.name)).join('')}</select></label><label>Операции<select id="audit-finance">${option('','Все')}${option('yes','Финансовые')}${option('no','Нефинансовые')}</select></label><label>Тренер<select id="audit-trainer">${option('','Все')}${ctx.trainers.map(t=>option(t.id,t.name)).join('')}</select></label><label>Раздел<select id="audit-type">${option('','Все')}${option('booking','Брони')}${option('subscription','Абонементы')}${option('wallet','Депозиты')}${option('account','Аккаунты')}${option('settings','Настройки')}${option('reply_template','Шаблоны')}${option('communication','Сообщения')}${option('room_block','Закрытое время')}</select></label>${ctx.session.membership.roles.some(r=>(typeof r==='string'?r:r.code)==='owner')?'<label class="check-row"><input type="checkbox" id="audit-hidden"><span>Убранные записи</span></label>':''}</div><ol class="usage-list audit-list" id="audit-list"></ol><p id="audit-status" role="status" class="muted"></p><button class="secondary" id="audit-more" hidden>Показать ещё</button>`;
    const fmt=createAuditFormat(zone);
    const load=async reset=>{if(reset){cursor=null;$('#audit-list').innerHTML='';}$('#audit-status').textContent='Загружаем…';
      try{const r=await api(scoped(`/audit-log?${new URLSearchParams({...Object.fromEntries(Object.entries(filters).filter(([,v])=>v)),...(cursor?{cursor}:{})})}`));if(!alive())return;
        const entry=e=>fmt.entry(e).replace(/<\/li>$/,`${e.details?`<p class="small">${esc(e.details)}</p>`:''}${e.canHide||e.canUndo?`<div class="audit-actions">${e.canUndo?`<button type="button" class="secondary small" data-undo="${esc(e.id)}">Отменить операцию</button>`:''}${e.canHide?`<button type="button" class="text-button small" data-hide="${esc(e.id)}">Убрать из журнала</button>`:''}</div>`:''}</li>`);
        $('#audit-list').insertAdjacentHTML('beforeend',r.entries.map(entry).join(''));
        $$('[data-hide]',$('#audit-list')).forEach(b=>b.onclick=()=>{modal('Убрать запись?','<p>Запись исчезнет из списка, но защищённая история сохранится.</p><div class="dialog-footer"><button class="secondary" type="button" id="ah-no">Отмена</button><button class="primary" type="button" id="ah-yes">Убрать</button></div>');$('#ah-no').onclick=closeModal;$('#ah-yes').onclick=async()=>{try{await api(scoped(`/audit-log/${b.dataset.hide}/hide`),{method:'POST',body:{}});closeModal();load(true);}catch(e){toast(e.message);}};});
        $$('[data-undo]',$('#audit-list')).forEach(b=>b.onclick=()=>{modal('Отменить операцию?','<form id="au-form" class="compact-form"><p>Оплата вернётся к прежнему способу, остатки пересчитаются.</p><label>Причина<textarea name="reason" required minlength="3" maxlength="500" rows="2"></textarea></label><div class="error" id="au-error" hidden></div><div class="dialog-footer"><button class="secondary" type="button" id="au-no">Закрыть</button><button class="primary" type="submit">Отменить операцию</button></div></form>');$('#au-no').onclick=closeModal;$('#au-form').onsubmit=async e=>{e.preventDefault();const f=e.currentTarget;busy(f,true);try{await api(scoped(`/audit-log/${b.dataset.undo}/undo`),{method:'POST',body:{reason:f.elements.reason.value.trim()}});closeModal();toast('Операция отменена.');load(true);}catch(error){errorBox($('#au-error'),error);busy(f,false);}};});
        cursor=r.nextCursor;$('#audit-more').hidden=!cursor;$('#audit-status').textContent=$('#audit-list').children.length?'':'Записей нет.';}
      catch(e){if(alive())$('#audit-status').textContent=e.message;}};
    const bind=(id,name)=>{$(id).onchange=e=>{filters[name]=e.target.value;load(true);};};bind('#audit-type','entityType');bind('#audit-from','from');bind('#audit-to','to');bind('#audit-actor','actorId');bind('#audit-finance','finance');bind('#audit-trainer','trainerId');
    $('#audit-hidden')?.addEventListener('change',e=>{filters.hidden=e.target.checked?'1':'';load(true);});$('#audit-more').onclick=()=>load(false);load(true);
  }

  // ---- Сотрудники и права (владелец) ----
  async function staff(container){
    const alive=guard();container.innerHTML='<p role="status">Загружаем сотрудников…</p>';
    let r;try{r=await api(scoped('/staff'));}catch(e){container.innerHTML=`<div class="error" role="alert">${esc(e.message)}</div>`;return;}if(!alive())return;
    container.innerHTML=`<section class="page-heading"><div><p class="eyebrow">КОМАНДА СТУДИИ</p><h1>Сотрудники</h1><p class="muted">У каждого администратора свой логин и пароль; все его входы и действия записываются.</p></div></section><section class="paper-card narrow-card"><h2>Пригласить администратора</h2><form id="staff-invite"><div class="two-fields"><label>Имя и фамилия<input name="name" required minlength="2" maxlength="100"></label><label>Электронная почта<input name="email" type="email" required maxlength="254"></label></div><div id="staff-invite-error" class="error" hidden></div><button class="primary" type="submit">Создать приглашение</button></form></section><div class="staff-list">${r.staff.map(s=>`<section class="paper-card staff-card" data-staff="${esc(s.id)}"><header><div><h2>${esc(s.name)} ${s.status!=='active'?`<span class="badge">${STATUS[s.status]}</span>`:''}</h2><p class="small muted">${s.role==='owner'?'Владелец':'Администратор'} · ${esc(s.email)}</p></div></header><p class="small muted">${s.logins.length?`Входы: ${s.logins.slice(0,5).map(l=>esc(when(l))).join(' · ')}`:'Ещё не входил'}</p>${s.permissions?`<form class="perm-form"><fieldset><legend>Права</legend>${Object.entries(r.permissionLabels).map(([code,label])=>`<label class="check-row"><input type="checkbox" name="${esc(code)}"${s.permissions[code]?' checked':''}><span>${esc(label)}</span></label>`).join('')}</fieldset><div class="action-row"><button class="primary" type="submit">Сохранить права</button><button class="secondary" type="button" data-recovery>Ссылка восстановления</button><button class="secondary ${s.status==='blocked'?'':'danger'}" type="button" data-block>${s.status==='blocked'?'Разблокировать':'Заблокировать'}</button></div></form>`:''}</section>`).join('')}</div>`;
    $('#staff-invite').onsubmit=async e=>{e.preventDefault();const f=e.currentTarget;busy(f,true);clearError($('#staff-invite-error'));try{const res=await api(scoped('/staff-invitations'),{method:'POST',body:{name:f.elements.name.value.trim(),email:f.elements.email.value.trim()}});linkModal('Приглашение администратора',res,'Передайте ссылку только этому сотруднику. По ней он задаст пароль и войдёт со своими правами.');f.reset();}catch(error){errorBox($('#staff-invite-error'),error);}finally{if(f.isConnected)busy(f,false);}};
    for(const card of $$('[data-staff]')){const member=r.staff.find(s=>s.id===card.dataset.staff),form=card.querySelector('.perm-form');if(!form)continue;
      form.onsubmit=e=>{e.preventDefault();const permissions=Object.fromEntries(Object.keys(r.permissionLabels).map(code=>[code,form.elements[code].checked]));
        modal('Подтвердите права',`<form id="perm-confirm"><p>Изменение прав администратора требует пароля владельца. После сохранения ${esc(member.name)} войдёт заново.</p><label>Ваш пароль<input name="password" type="password" autocomplete="current-password" required maxlength="128"></label><div id="perm-error" class="error" hidden></div><div class="dialog-footer"><button class="primary" type="submit">Сохранить права</button></div></form>`);
        $('#perm-confirm').onsubmit=async ev=>{ev.preventDefault();const f=ev.currentTarget;busy(f,true);try{await api(scoped(`/staff/${member.id}/permissions`),{method:'POST',body:{password:f.elements.password.value,permissions}});closeModal();toast('Права сохранены.');staff(container);}catch(error){errorBox($('#perm-error'),error);}finally{if(f.isConnected)busy(f,false);}};};
      form.querySelector('[data-recovery]').onclick=async()=>{try{linkModal('Восстановление доступа',await api(scoped(`/staff/${member.id}/recovery`),{method:'POST',body:{}}),'Передайте ссылку только этому сотруднику.');}catch(e){toast(e.message);}};
      form.querySelector('[data-block]').onclick=()=>statusModal(member,()=>staff(container));}
  }
  // Дополнение №3 §8: technical questions sent from «Помощь».
  async function support(container){
    const alive=guard();
    container.innerHTML=`<section class="page-heading"><div><h1>Обращения в поддержку</h1><p class="muted">Технические вопросы из раздела «Помощь» со скриншотами.</p></div></section><ol class="usage-list audit-list" id="support-list"></ol><p id="support-status" role="status" class="muted">Загружаем…</p>`;
    const load=async()=>{try{const r=await api(scoped('/support'));if(!alive())return;
      $('#support-list').innerHTML=r.requests.map(q=>`<li class="support-item${q.status==='done'?' is-done':''}"><div class="entry-row"><strong>${esc(q.userName)}</strong><span class="small muted">${esc(when(q.createdAt))}</span></div><p class="support-body">${esc(q.body)}</p>${q.hasScreenshot?`<a class="support-shot" href="/api/v1${scoped(`/support/${q.id}/screenshot`)}" target="_blank" rel="noopener"><img src="/api/v1${scoped(`/support/${q.id}/screenshot`)}" alt="Скриншот" loading="lazy"></a>`:''}<details><summary>Устройство</summary><p class="small muted">${esc(q.device||'—')}</p></details>${q.status==='done'?'<p class="small muted">Решено</p>':`<button class="secondary small" data-done="${esc(q.id)}">Отметить решённым</button>`}</li>`).join('');
      $('#support-status').textContent=r.requests.length?'':'Обращений пока нет.';
      $$('[data-done]').forEach(b=>b.onclick=async()=>{b.disabled=true;try{await api(scoped(`/support/${b.dataset.done}/done`),{method:'POST',body:{}});load();}catch(e){b.disabled=false;toast(e.message);}});}
    catch(e){if(alive())$('#support-status').textContent=e.message;}};
    load();
  }
  // ТЗ 27.11.2026: «Ключи от студии» — who has a key now.
  async function keysPage(container){
    const alive=guard();container.innerHTML='<section class="page-heading"><div><h1>Ключи от студии</h1><p class="muted">Тренеры, у которых сейчас есть ключ. Выдать или отметить возврат — в карточке тренера, вкладка «Документы».</p></div></section><div id="keys"><p role="status">Загружаем…</p></div>';
    try{const r=await api(scoped('/key-holders'));if(!alive())return;
      const day=v=>new Intl.DateTimeFormat('ru-RU',{day:'numeric',month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(`${v}T12:00:00Z`));
      $('#keys').innerHTML=r.holders.length?`<section class="card"><div class="list-card client-list flat">${r.holders.map(h=>`<a class="client-row" href="#/trainers/${esc(h.trainerId)}/documents"><span class="client-row-text"><strong>${esc(h.name)}${h.phone4?` · ${esc(h.phone4)}`:''}</strong><span class="small muted">ключ выдан ${esc(day(h.issuedOn))}</span></span><span class="chev" aria-hidden="true">›</span></a>`).join('')}</div><p class="small muted fx-note">Ключей выдано: ${r.holders.length}</p></section>`:'<section class="card"><p class="muted">Сейчас ключей у тренеров нет.</p></section>';}
    catch(e){if(alive())$('#keys').innerHTML=`<div class="error" role="alert">${esc(e.message)}</div>`;}
  }
  return {keysPage,studioClients,studioClientCard,home,refundsPage,waitlistReady,newTrainersPage,dayBookings,trainingPayments,debtsPage,occupancyPage,trainers,trainerCard,newTrainer,trainerSection,finance,audit,staff,support};
}
