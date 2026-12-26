import {api,scoped} from './api.js';
import {$,$$,esc,key,money,option,modal,closeModal,toast,errorBox,clearError,busy,plural,dateKey} from './ui.js';
import {pw,back,flow,box,fold,arrow,icon,CROSS,loading as mkLoading,failed,nothing,tabs as glassTabs} from './maket.js';
import {createResidencyOwner} from './residency-owner.js';
import {hourglass,mountHourglass} from './hourglass.js';

// ТЗ 23.12.2026 «SÕL Resident»: the trainer's card, tab and early-booking screen; the owner's and the
// administrator's section; the marks on cancelled rentals; the analytics tab. The server decides everything.
const DAYS=['','Понедельник','Вторник','Среда','Четверг','Пятница','Суббота','Воскресенье'],SHORT=['','Пн','Вт','Ср','Чт','Пт','Сб','Вс'];
const SUN='<svg class="rs-sun" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2.8v2.6M12 18.6v2.6M2.8 12h2.6M18.6 12h2.6M5.5 5.5l1.8 1.8M16.7 16.7l1.8 1.8M18.5 5.5l-1.8 1.8M7.3 16.7l-1.8 1.8"/></svg>';
const CYCLE={draft:'На согласовании',approved:'Согласовано',published:'Опубликовано',closed:'Предзапись завершена',missed:'Предзапись не открывалась'};
const DATE_STATE={available:'Доступна',booked:'Забронирована',held:'Состоялась',no_show:'Не пришел',unavailable:'Недоступна',unused:'Не использована',revoked:'Отозвана'};
const REASON={capacity:'Недостаточная вместимость',clients_unknown:'Не известно число клиентов — уточните',trainer:'Пересечение тренера',no_room:'Нет доступного зала',overlap:'Пересечение',closed:'Студия или зал закрыты',no_dates:'Нет доступных дат',duration:'Такой длительности нет в тарифах',owner:'Исключено владельцем',trainer_inactive:'Тренер не активен'};
const LOST={closed:'закрыто',taken:'зал занят',conflict:'нет свободного зала',trainer:'у тренера другая бронь',booked:'уже забронировано'};
const GROUP_OPTIONS=[['MAT','MAT'],['REFORMER_SOLO','REFORMER, 1 клиент'],['SPLIT_DUO','SPLIT, 2 клиента']];

export function createResidencyUI(ctx){
  const zone=ctx.config.studio.timezone,currency=ctx.config.currencyCode,staff=!!ctx.config.capabilities.manageAll;
  const clock=m=>`${String(Math.floor(m/60)%24).padStart(2,'0')}:${String(m%60).padStart(2,'0')}`,span=i=>`${clock(i.startMinute)}–${clock(i.startMinute+i.durationMinutes)}`;
  const fmt=(opts,value)=>new Intl.DateTimeFormat('ru-RU',opts).format(value),noon=d=>new Date(`${d}T12:00:00Z`);
  const dayMonth=d=>fmt({day:'numeric',month:'long',timeZone:'UTC'},noon(d));
  const monthName=m=>fmt({month:'long',year:'numeric',timeZone:'UTC'},noon(m)).replace(/\s*г\.$/,''),cap=s=>s?s[0].toUpperCase()+s.slice(1):s;
  const moment=iso=>fmt({day:'numeric',month:'long',hour:'2-digit',minute:'2-digit',hourCycle:'h23',timeZone:zone},new Date(iso)).replace(' в ',', ');
  const dayOf=iso=>fmt({day:'numeric',month:'long',timeZone:zone},new Date(iso));
  const roomName=c=>ctx.config.rooms.find(r=>r.code===c)?.name||String(c||'').replace(/_/g,' ');
  const rentals=n=>`${n} ${plural(n,'аренда','аренды','аренд')}`,rentalsAcc=n=>`${n} ${plural(n,'аренду','аренды','аренд')}`,dates=n=>`${n} ${plural(n,'дата','даты','дат')}`,clients=n=>`${n} ${plural(n,'клиент','клиента','клиентов')}`;
  const where=i=>i.group==='REFORMER_SOLO'?`${roomName('REFORMER_1')} или ${roomName('SPLIT_REFORMER')}`:roomName((i.rooms||[])[0]||i.room||i.roomCode||(i.group==='SPLIT_DUO'?'SPLIT_REFORMER':'MAT_1'));
  const fail=(host,e,again)=>{if(!host?.isConnected)return;host.innerHTML=`<div class="error" role="alert">${esc(e.message)}</div><button type="button" class="secondary small rs-retry">Повторить</button>`;$('.rs-retry',host).onclick=again;};
  const loading='<p role="status" class="muted">Загружаем…</p>';

  // ---- The trainer: one status for the home page and the profile ----
  const cacheKey=()=>`sol-residency2-${ctx.session.user.id}`;
  async function loadMe(){
    try{const me=await api(scoped('/residency/me'));try{localStorage.setItem(cacheKey(),JSON.stringify({at:Date.now(),me}));}catch{}return {me};}
    catch(e){if(e.status&&e.status<500)throw e;let saved=null;try{saved=JSON.parse(localStorage.getItem(cacheKey())||'null');}catch{}if(!saved)throw e;return {me:saved.me,savedAt:saved.at};}
  }
  const stale=at=>at?`<p class="rs-stale" role="status">Нет связи. Показаны данные на ${esc(moment(new Date(at).toISOString()))}.</p>`:'';
  // ТЗ 24.12.2026: the trainer reads the hours as «Каждый понедельник, 10:00–11:00»; dates of the calculation and
  // of the owner's approval, and anything about other trainers, never appear here.
  const EVERY=['','Каждый понедельник','Каждый вторник','Каждую среду','Каждый четверг','Каждую пятницу','Каждую субботу','Каждое воскресенье'];
  const ico=d=>`<svg class="rs-i" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
  const I={ok:ico('<path d="m5 12.5 4.5 4.5L19 7.5"/>'),skip:ico('<path d="M6 12h12"/>'),miss:ico('<circle cx="12" cy="12" r="5.5"/>'),open:ico('<rect x="4" y="5.5" width="16" height="14.5" rx="2.5"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4m-6.500 7.500 2 2 4-4"/>'),
    lock:ico('<circle cx="12" cy="12" r="8"/><path d="M12 7.500V12l3 2"/>'),back:ico('<path d="M5 12a7 7 0 1 1 2.200 5.100M5 12V7M5 12h5"/>'),info:ico('<circle cx="12" cy="12" r="8.500"/><path d="M12 11v5M12 7.800v.1"/>'),edit:ico('<path d="M4 20h4L19 9l-4-4L4 16v4Z"/><path d="m13.500 6.500 4 4"/>'),go:ico('<path d="m9 5 7 7-7 7"/>')};
  const at=iso=>fmt({day:'numeric',month:'long',timeZone:zone},new Date(iso))+' в '+fmt({hour:'2-digit',minute:'2-digit',hourCycle:'h23',timeZone:zone},new Date(iso));
  const hall=i=>i.group==='MAT'?'MAT':i.group==='SPLIT_DUO'?roomName('SPLIT_REFORMER'):where(i);
  const ofDates=n=>`${n} ${plural(n,'даты','дат','дат')}`;
  // §3.3: how many dates of the interval are booked and how many are left, from the dates themselves.
  function datesStatus(i){
    const n=(...st)=>[...i.dates,...(i.missing||[])].filter(d=>st.includes(d.state)).length,booked=n('booked','held','no_show'),free=n('available');
    if(!booked)return free?`${free%10===1&&free%100!==11?'Доступна':'Доступно'} ${dates(free)} для бронирования`:'Сейчас нет доступных дат';
    return free?`${booked%10===1&&booked%100!==11?'Забронирована':'Забронировано'} ${booked} из ${ofDates(booked+free)}`:'Все даты забронированы';
  }
  const presaleLink=(i,more='')=>`<div class="rs-slot"><a href="#/presale?interval=${esc(i.id)}"><span class="rs-slot-main"><strong>${EVERY[i.weekday]}</strong><b>${span(i)}</b><span>${esc(hall(i))} · ${i.durationMinutes} минут</span><span class="rs-slot-state">${datesStatus(i)==='Все даты забронированы'?I.ok:I.open}${datesStatus(i)}</span></span>${I.go}</a>${more}</div>`;
  function statusCard(me,{profile=false}={}){
    const c=me.current,link=(href,text)=>`<a class="rs-link" href="${href}">${text}</a>`,own=profile?'':link('#/profile?tab=residency','Мое резидентство'),bookings=`<a class="rs-cta" href="#/history">Мои бронирования ${I.go}</a>`;
    if(me.state==='none'||me.state==='off'||!c)return `<section class="card home-card rs-card is-light"><div class="rs-head"><h2>SÕL Resident</h2>${SUN}</div><p class="rs-title">Твое привычное время в SÕL</p><p class="rs-note">Бронируй залы регулярно в одно и то же время и получай доступ к ранней записи за три дня до ее открытия для всех.</p>${me.enabled&&!me.progress.length?`<p class="rs-note">Следующая предзапись: <strong>${cap(esc(monthName(me.next.presaleMonth)))}</strong>, ${esc(at(me.next.presaleAt))}</p>`:''}<div class="rs-foot">${profile?'<button type="button" class="text-button rs-link" data-how>Как стать резидентом</button>':link('#/profile?tab=residency&part=how','Как стать резидентом')}</div></section>`;
    const dark=body=>`<section class="card home-card rs-card is-resident"><div class="rs-head"><h2>SÕL Resident</h2>${SUN}</div>${body}</section>`;
    if(c.open)return dark(`<p class="rs-open">${I.open}Предзапись открыта</p><p class="rs-month-name">${cap(esc(monthName(c.month)))}</p><p class="rs-note">До ${esc(at(c.openAt))}</p><div class="rs-slots">${c.intervals.map(i=>presaleLink(i,profile?regularity(i):'')).join('')}</div>${own?`<div class="rs-foot">${own}</div>`:''}`);
    return dark(`<p class="rs-note rs-over">Следующая предзапись</p><p class="rs-month-name">${cap(esc(monthName(me.next.presaleMonth)))}</p><p>${esc(at(me.next.presaleAt))}</p><p class="rs-note">Спасибо, что выбираешь SÕL.</p><div class="rs-foot">${me.state==='closed'?bookings:''}${own}</div>`);
  }
  // §6.1: eight weeks as eight cells — a colour, a sign and a date; a press tells the rest.
  const WEEK={held:['Аренда состоялась','Состоялось',I.ok],excluded:['Дата не учитывается в статистике','Не учитывается',I.skip],missed:['Аренда не состоялась','Не состоялось',I.miss]};
  function regularity(i){
    const s=i.stats;if(!s||!i.weeks?.length)return i.source==='manual'?`<p>${icon('tick')}Это время закреплено за тобой студией.</p>`:'';
    const share=s.counted?`${String(Math.round(s.held/s.counted*1000)/10).replace('.',',')}%`:'—',short=d=>`${Number(d.slice(8))}.${d.slice(5,7)}`;
    return `<details class="foldSOL rs-reg"><summary>История регулярности${arrow()}</summary><ol class="rs-cells">${[...i.weeks].sort((a,b)=>a.date.localeCompare(b.date)).map(w=>`<li><button type="button" class="is-${w.result}" aria-pressed="false" data-week="${esc(w.date)}" data-result="${w.result}"${w.bookingId?` data-of="${esc(w.bookingId)}"`:''} aria-label="${esc(dayMonth(w.date))}: ${WEEK[w.result][0]}">${WEEK[w.result][2]}<span>${short(w.date)}</span></button></li>`).join('')}</ol>
      <div class="rs-week-say" role="status" hidden></div><ul class="rs-key">${Object.entries(WEEK).map(([k,[,text,sign]])=>`<li class="is-${k}"><i>${sign}</i><span>${text}</span><strong>${s[k]}</strong></li>`).join('')}</ul><p class="rs-share"><span>Регулярность</span><strong>${share}</strong></p></details>`;
  }
  function wireRegularity(root){$$('[data-week]',root).forEach(b=>b.onclick=()=>{
    const box=$('.rs-week-say',b.closest('.rs-reg')),on=b.getAttribute('aria-pressed')!=='true';$$('[data-week]',b.closest('.rs-reg')).forEach(x=>x.setAttribute('aria-pressed',String(on&&x===b)));box.hidden=!on;if(!on)return;
    box.innerHTML=`<p><strong>${esc(dayMonth(b.dataset.week))}</strong><br>${WEEK[b.dataset.result][0]}</p>${b.dataset.of?'<button type="button" class="text-button">Открыть бронирование</button>':''}`;$('button',box)?.addEventListener('click',()=>ctx.openDetail(b.dataset.of));});}
  async function homeCard(host){
    if(!host)return;
    try{const {me,savedAt}=await loadMe();if(!host.isConnected)return;if(me.state==='off'){host.hidden=true;return;}host.hidden=false;host.innerHTML=stale(savedAt)+statusCard(me);}
    catch{if(host.isConnected){host.hidden=true;}}
  }
  const plain=t=>String(t||'').replace(/ё/g,'е');
  // Карточка постоянного часа (фото 26.12.2026): день и время, зал, состояние, история регулярности.
  const slotCard=(i,state,past,cls='')=>`<div class="icebox resCard ${cls}"><div class="resWhen"><h3>${DAYS[i.weekday]}</h3><strong>${span(i)}</strong></div><p class="resHall">${esc(hall(i))} · ${i.durationMinutes}&nbsp;минут</p><div class="resState">${state}</div>${past}</div>`;
  // «История регулярности»: у постоянного часа — статус по месяцам, у будущего — сколько аренд состоялось и время.
  const same=(a,b)=>['weekday','startMinute','durationMinutes','group'].every(k=>a[k]===b[k]);
  const monthsPast=(i,me)=>fold('История регулярности',`<ul class="resMonths"><li><span>${cap(esc(monthName(me.current.month)))}</span><b>Подтверждено</b></li>${me.history.filter(h=>h.month!==me.current.month&&h.intervals.some(x=>same(x,i))).map(h=>`<li><span>${cap(esc(monthName(h.month)))}</span><b>Постоянный час</b></li>`).join('')}</ul>`);
  const countPast=p=>fold('История регулярности',`<p>${p.held===1?'Состоялась':'Состоялось'} ${rentals(p.held)} из ${p.target}</p><p>${DAYS[p.weekday]} · ${span(p)}</p>`);
  const stateLine=(k,text)=>`<p>${icon(k)}${text}</p>`;
  function futureCard(p){
    const n=Math.min(p.held,p.target);
    return slotCard(p,`<div class="resCount"><span>Состоялось аренд</span><b>${n} из ${p.target}</b></div><progress max="${p.target}" value="${n}" aria-label="${esc(`${DAYS[p.weekday]}, ${span(p)}: состоялось аренд`)}"></progress>${p.former?stateLine('history','Ранее постоянное время'):''}${stateLine('info',esc(plain(p.label)))}${p.hint?stateLine('clock',esc(plain(p.hint))):''}`,countPast(p));
  }
  const given=i=>i.source==='manual'?stateLine('res','Это время закреплено за тобой студией.'):'';
  const confirmedCard=(i,me)=>slotCard(i,stateLine('tick',`Подтверждено на ${esc(monthName(me.current.month))}`)+stateLine('clock','Предзапись завершена')+given(i),monthsPast(i,me));
  const openCard=(i,me)=>{const all=datesStatus(i)==='Все даты забронированы';return slotCard(i,`${stateLine(all?'tick':'book',datesStatus(i))}${given(i)}<a class="${all?'sbutton':'cta'}" href="#/presale?interval=${esc(i.id)}">${all?'Посмотреть даты':'Выбрать даты'}</a>`,monthsPast(i,me),'rs-slot');};
  const campaignOf=me=>me.current?.open?{month:me.current.month,open:true}:{month:me.next.presaleMonth,open:false};
  // Плашка с песочными часами: текст зависит только от границ месяца, которые прислал сервер (ТЗ 26.12.2026).
  function heroText(g,me){
    const month=g.month||me.next?.presaleMonth,name=month?monthName(month):'';
    const [kicker,note]=g.state==='presale'?['Предзапись открыта',`С ${dayOf(g.open)}`]:g.state==='general'?['Общая запись',`С ${dayOf(g.general)}`]:['Следующая предзапись',g.state==='running'?at(g.open):'Дата уточняется'];
    return `<small>${kicker}</small>${name?`<strong${name.length>12?' class="is-long"':''}>${esc(name)}</strong>`:''}<span>${esc(note)}</span>`;
  }
  // Окно-«билет» на главной: один раз на кампанию, показ запоминается на устройстве.
  async function campaign(){
    if(staff)return;let me;try{const r=await loadMe();if(r.savedAt)return;me=r.me;}catch{return;}
    if(!me.enabled||!me.next)return;const c=campaignOf(me),seen=`sol-resident-campaign-${ctx.session.user.id}-${c.month}`;
    try{if(localStorage.getItem(seen))return;}catch{return;}
    if($('dialog[open]')||!/^#?\/?(home)?$/.test(location.hash))return;
    modal('Резидентство','');
    $('#dialog-body').innerHTML=`<div class="pcard ruby resIntro"><button type="button" class="resX" aria-label="Закрыть">${CROSS}</button>${pw}<div class="resBody"><h2 id="dialog-title" class="kicker">Резидентство</h2><strong>${esc(monthName(c.month))}</strong><span>${c.open?`Предзапись открыта до ${esc(at(me.current.openAt))}`:`Предзапись с ${esc(at(me.next.presaleAt))}`}</span></div><div class="resActions"><button type="button" class="resMore">Подробнее ${arrow()}</button><button type="button" data-later>Позже</button></div></div>`;
    try{localStorage.setItem(seen,'1');}catch{}
    $('.resX').onclick=$('[data-later]').onclick=closeModal;$('.resMore').onclick=()=>{closeModal();location.hash='#/profile?tab=residency';};
  }
  const DATE_ICON={available:I.open,booked:I.ok,held:I.ok};
  const historyList=list=>list.map(h=>fold(`<span>${cap(esc(monthName(h.month)))}<small>${h.intervals.length} ${plural(h.intervals.length,'постоянный интервал','постоянных интервала','постоянных интервалов')}</small></span>`,h.intervals.map(i=>`<div class="mf-past-slot"><b>${DAYS[i.weekday]} · ${span(i)}</b><small>${esc(hall(i))} · ${i.durationMinutes} минут</small><ul class="rs-pastdates">${i.dates.map(d=>`<li><span>${esc(dayMonth(d.date))}</span><span class="is-${d.state}">${DATE_ICON[d.state]||I.miss}${DATE_STATE[d.state]||''}</span></li>`).join('')}</ul></div>`).join(''))).join('');
  const intervalCards=c=>c.intervals.map(i=>`<details class="rs-int"><summary><span><strong>${DAYS[i.weekday]}, ${span(i)}</strong><span class="small muted">${esc(where(i))}</span></span><span class="small">${i.dates.filter(d=>['booked','held','no_show'].includes(d.state)).length} из ${i.dates.length}</span></summary><ul class="rs-dates">${i.dates.map(dateLine).join('')}</ul></details>`).join('');
  function dateLine(d){return `<li><span>${esc(dayMonth(d.date))}</span><span class="rs-chip is-${d.state}">${DATE_STATE[d.state]||''}${d.roomCode&&['booked','held'].includes(d.state)?` · ${esc(roomName(d.roomCode))}`:''}</span></li>`;}
  const RULES=me=>[['Регулярность','Для постоянного часа бронируй один зал в тот же день недели, на то же время и длительность. Учитываются состоявшиеся аренды.'],
    ['Доступ',`${me.params.publishDay}-го открывается ранняя запись на предоставленные интервалы. ${me.params.openDay}-го начинается общая запись. Остальные часы доступны на общих условиях.`],
    ['Выбор и оплата','Выбирай только нужные даты. Каждая аренда оплачивается отдельно. Закрепленный интервал сам по себе не создает бронь.'],
    ['Управление','Оплатить, перенести или отменить аренду можно в календаре или в <a class="solLink" href="#/history">«Моих бронированиях»</a>.'],
    ['Пересмотр','Постоянные часы пересматриваются ежемесячно с учетом регулярности аренд и доступности залов.']];
  // Блокнот перелистывает одну страницу при открытии и возвращает ее при закрытии.
  const BOOK='<span class="mini paperBook" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M12 6Q8 3 1.5 4.5V19Q7 17.5 12 20.5Q17 17.5 22.5 19V4.5Q16 3 12 6V20.5"/><path d="M4.6 9l4 .35m-4 3 3 .3M15.5 10l4-.4m-4 3.5 3-.3"/></svg><span class="leaf"><svg viewBox="0 0 24 24"><path d="M12 6Q16 2.5 21 3V17Q16 17 12 20.5Z"/><path d="M15 8.5l3.2-.9M15 12l2.2-.65"/></svg></span></span>';
  let edgeTimer=null,hoursTab='now',glassView=null,awake=null;
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)awake?.();});
  async function profileTab(host,{again=false}={}){
    // При входе всегда «Постоянные»; когда данные обновились сами, вкладка и раскрытые строки остаются как были.
    const opened=again?$$('.rs-cabinet details[id][open]',host).map(d=>d.id):[];if(!again)hoursTab='now';
    clearTimeout(edgeTimer);awake=null;if(!again){glassView?.stop();glassView=null;}const tabbed=Boolean(host.dataset.tab),put=html=>{host.innerHTML=tabbed?html:flow(back('Резидентство','profile')+html);};
    if(!again)put(mkLoading());
    try{const {me,savedAt}=await loadMe();if(!host.isConnected)return;const c=me.enabled?me.current:null;
      const row=(id,k,title,body,cls)=>`<details id="${id}"><summary>${k==='book'?BOOK:`<span class="mini" aria-hidden="true">${icon(k)}</span>`}${title}${arrow()}</summary><div class="answerSOL ${cls}">${body}</div></details>`;
      const now=()=>c?c.intervals.map(i=>c.open?openCard(i,me):confirmedCard(i,me)).join('')+(me.state==='closed'?'<a class="sbutton" href="#/history">Мои бронирования</a>':''):`<div class="icebox resAbout"><h3>Пока нет постоянных часов</h3><p>Бронируй залы регулярно в одно и то же время и получай доступ к ранней записи за три дня до ее открытия для всех.</p><button type="button" class="sbutton" data-how>Как стать резидентом</button></div>`;
      const later=()=>me.progress.length?me.progress.map(futureCard).join(''):nothing('Пока нет будущих часов','Бронируй зал в один и тот же день и час, и здесь появится прогресс.');
      const parts={now,later};
      // Время сервера идет дальше от момента ответа; сохраненный без связи ответ досчитывается от своего часа.
      const served=Date.parse(me.now),since=savedAt||Date.now(),serverNow=()=>served+Date.now()-since;glassView?.stop();glassView=null;
      put(`<div class="rs-cabinet points">${stale(savedAt)}${me.enabled?`<div class="resHero"><div class="resGlass" aria-hidden="true"></div><div class="resHeroText" aria-live="polite">${heroText(hourglass(serverNow(),me.hourglass),me)}</div></div>`:`<div class="practiceSOL">${box('<p>Программа резидентства сейчас не действует. Общая запись работает как обычно.</p>')}</div>`}
        <div class="faqSOL">${row('rs-how','book','Как работает резидентство',`<div class="rayGuide">${RULES(me).map(([q,a])=>`<h3>${q}</h3><p>${a}</p>`).join('')}</div>`,'resRules')}${row('rs-history','history','История резидентства',me.history.length?`<div class="practiceSOL">${historyList(me.history)}</div>`:'<p>Здесь появятся прошлые месяцы с постоянными часами.</p>','resPast')}</div>
        ${me.enabled?`<h2>Мои часы</h2>${glassTabs([['now','Постоянные'],['later','Будущие']],hoursTab,'hours','Мои часы')}<div class="practiceSOL" id="rs-hours"></div>`:''}</div>`);
      const show=id=>{const d=$(id,host);if(d){d.open=true;d.scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});}};
      const hours=$('#rs-hours',host),pick=k=>{hoursTab=k;$$('[data-hours]',host).forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.hours===k)));hours.innerHTML=parts[k]();wireRegularity(hours);$('[data-how]',hours)?.addEventListener('click',()=>show('#rs-how'));};
      if(hours){$$('[data-hours]',host).forEach(b=>b.onclick=()=>pick(b.dataset.hours));pick(hoursTab);}
      for(const id of opened){const d=$('#'+id,host);if(d)d.open=true;}
      const part=again?null:ctx.routeQuery?.get('part');if(part==='history')show('#rs-history');if(part==='how')show('#rs-how');
      if(!me.enabled)return;
      // Часы сами меняют состояние на границе; список часов обновляется следом: раннюю запись сервер открывает в течение минуты.
      const refresh=ms=>{clearTimeout(edgeTimer);edgeTimer=setTimeout(()=>{if(host.isConnected&&$('.rs-cabinet',host))profileTab(host,{again:true});},ms);};
      glassView=mountHourglass($('.resGlass',host),{clock:serverNow,periods:me.hourglass,onPhase:g=>{$('.resHeroText',host).innerHTML=heroText(g,me);refresh(g.state==='presale'?65000:1500);}});
      awake=()=>{if(!host.isConnected||!$('.rs-cabinet',host)){awake=null;return;}if(Date.now()-since>60000)refresh(0);};
    }catch(e){if(!host.isConnected||again)return;put(failed(e,'rs-again'));$('#rs-again').onclick=()=>profileTab(host);}
  }

  // ---- Early booking: one interval on a screen (ТЗ 24.12.2026, §4) ----
  const keep={off:new Set(),counts:new Map(),agreed:new Set(),keys:new Map(),done:new Map(),notes:new Map(),edit:null};
  let presaleTimer=null;
  const HOME='#/profile?tab=residency';
  async function presale(main,{again=false}={}){
    clearTimeout(presaleTimer);
    if(staff){main.innerHTML='<div class="empty-state"><h1>Предзапись доступна тренерам</h1><a class="button primary" href="#/residency">К разделу «Резидентство»</a></div>';return;}
    const id=ctx.routeQuery?.get('interval');if(!id){location.replace(HOME);return;}
    if(!again){keep.done.clear();keep.edit=null;}
    if(!$('#rs-presale',main)||!again)main.innerHTML=flow(`${back('Предзапись','profile?tab=residency')}<div class="practiceSOL" id="rs-presale">${mkLoading()}</div>`);
    const host=$('#rs-presale',main);let p;
    try{p=await api(scoped('/residency/presale'));
      // The chosen numbers of clients survive a refresh; rooms and prices for them are counted again by the server.
      const changed=p.open?p.intervals.flatMap(i=>i.dates).filter(d=>['available','unavailable'].includes(d.state)&&keep.counts.has(d.rightId)&&keep.counts.get(d.rightId)!==d.clientCount):[];
      if(changed.length)merge(p,(await api(scoped('/residency/presale/quote'),{method:'POST',body:{items:changed.map(d=>({rightId:d.rightId,clientCount:keep.counts.get(d.rightId)}))}})).dates);
    }catch(e){if(host.isConnected){host.innerHTML=failed(e,'rs-again');$('#rs-again').onclick=()=>presale(main,{again});}return;}
    if(!host.isConnected)return;
    const empty=(title,text,links)=>{host.innerHTML=box(`<h2 class="resTitle">${title}</h2><p>${text}</p><div class="mf-acts">${links}</div>`,'mf-about');},calendar='<a class="sbutton" href="#/calendar">Открыть календарь</a>',mine='<a class="sbutton" href="#/history">Мои бронирования</a>',toRes=`<a class="cta" href="${HOME}">К резидентству</a>`;
    if(!p.enabled)return empty('Предзапись сейчас недоступна','Забронировать время можно в календаре по обычным правилам.',calendar);
    if(!p.open)return empty(p.month?`Предзапись на ${esc(monthName(p.month))} завершена`:'Предзапись сейчас закрыта',`${p.month?'Общая запись открыта для всех тренеров, время можно выбрать в календаре. Уже оформленные аренды сохранены.<br>':''}Следующая предзапись: ${esc(monthName(p.next.presaleMonth))}, ${esc(at(p.next.presaleAt))}.`,calendar+(p.month?mine:toRes));
    const i=p.intervals.find(x=>x.id===id);if(!i)return empty('Эти часы изменились','Открой список своих постоянных часов.',toRes);
    const left=Date.parse(p.openAt)-Date.parse(p.now);if(left<864e5*3)presaleTimer=setTimeout(()=>{if(host.isConnected)presale(main,{again:true});},left+1500);
    host.innerHTML=`<section class="rs-presale" data-int="${esc(i.id)}"></section>`;drawInterval(main,p,i);
  }
  const merge=(p,fresh)=>{const map=new Map(fresh.map(d=>[d.rightId,d]));for(const i of p.intervals)i.dates=i.dates.map(d=>map.get(d.rightId)||d);};
  const consentKey=d=>`${d.rightId}|${d.roomCode}|${d.chargeMinor}`;
  function drawInterval(main,p,i){
    const host=$(`[data-int="${CSS.escape(i.id)}"]`,main);if(!host)return;
    const free=i.dates.filter(d=>d.state==='available'),chosen=free.filter(d=>!keep.off.has(d.rightId)),total=chosen.reduce((n,d)=>n+d.chargeMinor,0),many=i.clientOptions.length>1,result=keep.done.get(i.id);
    const agreed=d=>keep.agreed.has(consentKey(d)),unsure=chosen.filter(d=>d.alternative&&!agreed(d)),all=[...i.dates,...(i.missing||[])].sort((a,b)=>a.date.localeCompare(b.date));
    const pencil=d=>keep.edit===d.rightId?`<label class="rs-clients small">Клиентов ${esc(dayMonth(d.date))}<select data-count="${esc(d.rightId)}">${i.clientOptions.map(n=>option(n,n,n===d.clientCount)).join('')}</select></label>`:`<button type="button" class="rs-edit" data-edit="${esc(d.rightId)}" aria-label="Изменить количество клиентов, ${esc(dayMonth(d.date))}">${clients(d.clientCount)}${I.edit}</button>`;
    const row=d=>{const day=`<strong>${esc(dayMonth(d.date))}</strong>`;
      if(d.state!=='available'){const booked=['booked','held','no_show'].includes(d.state),many_=many&&d.reason==='capacity'&&d.rightId;
        return `<li class="rs-day is-off"><span class="rs-off-ico">${booked?I.ok:I.lock}</span><span class="rs-day-main">${day}<span class="small">${booked?`${DATE_STATE[d.state]}${d.roomCode?` · ${esc(roomName(d.roomCode))}`:''}`:`Недоступна. ${esc(d.message||'')}`}</span></span>${d.bookingId?`<button type="button" class="text-button" data-open="${esc(d.bookingId)}">Открыть</button>`:d.waitlistRoom?`<button type="button" class="text-button" data-wait="${esc(d.rightId)}">В лист ожидания</button>`:many_?pencil(d):''}</li>`;}
      const on=!keep.off.has(d.rightId);
      return `<li class="rs-day${on?' is-on':''}"><div class="rs-day-row"><label class="rs-pick"><input type="checkbox" data-pick="${esc(d.rightId)}"${on?' checked':''}><span class="rs-day-main">${day}<span class="small muted">${esc(roomName(d.roomCode))}${many?'':` · ${clients(d.clientCount)}`}</span></span></label>${on&&many?pencil(d):''}<span class="rs-price">${money(d.chargeMinor,currency)}</span></div>
        ${on&&d.alternative?`<div class="rs-alt${agreed(d)?' is-agreed':''}">${agreed(d)?`<p class="rs-alt-ok">${I.ok}Замена подтверждена: ${esc(roomName(d.roomCode))}</p><button type="button" class="text-button" data-disagree="${esc(d.rightId)}">Изменить</button>`:`<p class="rs-alt-text">${I.info}<span>${esc(d.alternativeText)}.</span></p><p class="small">${esc(roomName(d.roomCode))} · ${span(i)} · ${money(d.chargeMinor,currency)}${d.specialPrice?`, по тарифу ${esc(roomName('REFORMER_1'))}`:''}</p><div class="rs-alt-acts"><button type="button" class="cta rs-yes" data-agree="${esc(d.rightId)}">Подтвердить ${esc(roomName(d.roomCode).replace(' REFORMER',''))}</button><button type="button" class="sbutton" data-drop="${esc(d.rightId)}">Исключить дату</button></div>`}</div>`:''}</li>`;};
    host.innerHTML=`<div class="pcard ruby resPass">${pw}<div class="resBody"><small class="kicker">${esc(monthName(p.month))} · до ${esc(at(p.openAt))}</small><strong>${EVERY[i.weekday]}</strong><span>${span(i)} · ${esc(hall(i))} · ${i.durationMinutes} минут${many?'':` · ${clients(i.clientCount)}`}</span></div></div>
      ${result?`<div class="icebox rs-result" role="status"><strong>${result.created?`Создано: ${rentals(result.created)}`:'Аренды не созданы'}</strong><ul>${[...result.results].sort((a,b)=>a.date.localeCompare(b.date)).map(r=>`<li>${r.ok?I.ok:I.info}<span><b>${esc(dayMonth(r.date))}</b> ${r.ok?`Забронировано · ${esc(roomName(r.roomCode))}`:`Не забронировано. ${esc(r.message)}`}</span></li>`).join('')}</ul>${result.created?`<a class="sbutton" href="#/history">Мои бронирования</a>`:''}</div>`:''}
      ${free.length?`<p class="rs-hint">Сними галочки с дат, в которые не планируешь приходить.</p><div class="rs-tools">${many?`<label class="rs-clients">Клиентов на выбранных датах<select data-count-all>${chosen.length&&chosen.every(d=>d.clientCount===chosen[0].clientCount)?'':'<option value="" selected>Разное</option>'}${i.clientOptions.map(n=>option(n,n,chosen.length>0&&chosen.every(d=>d.clientCount===n))).join('')}</select></label>`:''}<button type="button" class="text-button" data-all="${chosen.length===free.length?'0':'1'}">${chosen.length===free.length?'Снять выбор со всех дат':'Выбрать все доступные даты'}</button></div>`:`<p class="rs-hint">${datesStatus(i)}.</p>`}
      <ul class="icebox rs-days">${all.map(row).join('')}</ul>
      ${free.length?`<details class="foldSOL icebox rs-notes"${keep.notes.get(i.id)?' open':''}><summary>Комментарий для студии${arrow()}</summary><textarea rows="2" maxlength="2000" data-notes aria-label="Комментарий для студии">${esc(keep.notes.get(i.id)||'')}</textarea></details>
      <p class="rs-total"><span>${chosen.length?`Выбрано: ${rentals(chosen.length)}`:'Даты не выбраны'}</span><strong>${money(total,currency)}</strong></p>${unsure.length?`<p class="small rs-need">Подтверди замену зала или исключи дату: ${unsure.map(d=>esc(dayMonth(d.date))).join(', ')}.</p>`:''}<div class="error" data-error hidden></div>
      <button type="button" class="cta rs-book" data-book${chosen.length&&!unsure.length?'':' disabled'}>${chosen.length?`Забронировать ${rentalsAcc(chosen.length)}`:'Выбери даты'}</button><p class="small muted rs-pay">Оплачивать сейчас не нужно. Каждая аренда оплачивается отдельно.</p>`:result?'':'<a class="sbutton rs-book" href="#/history">Мои бронирования</a>'}`;
    const redraw=()=>drawInterval(main,p,i),touch=()=>keep.keys.delete(i.id),dated=id=>i.dates.find(d=>d.rightId===id),focus=q=>$(q,host)?.focus({preventScroll:true});
    $$('[data-pick]',host).forEach(x=>x.onchange=()=>{x.checked?keep.off.delete(x.dataset.pick):keep.off.add(x.dataset.pick);touch();redraw();focus(`[data-pick="${CSS.escape(x.dataset.pick)}"]`);});
    $('[data-all]',host)?.addEventListener('click',e=>{for(const d of free)e.currentTarget.dataset.all==='1'?keep.off.delete(d.rightId):keep.off.add(d.rightId);touch();redraw();focus('[data-all]');});
    $$('[data-agree]',host).forEach(x=>x.onclick=()=>{keep.agreed.add(consentKey(dated(x.dataset.agree)));touch();redraw();focus(`[data-disagree="${CSS.escape(x.dataset.agree)}"]`);});
    $$('[data-disagree]',host).forEach(x=>x.onclick=()=>{keep.agreed.delete(consentKey(dated(x.dataset.disagree)));touch();redraw();});
    $$('[data-drop]',host).forEach(x=>x.onclick=()=>{keep.off.add(x.dataset.drop);touch();redraw();focus(`[data-pick="${CSS.escape(x.dataset.drop)}"]`);});
    $$('[data-edit]',host).forEach(x=>x.onclick=()=>{keep.edit=x.dataset.edit;redraw();focus(`[data-count="${CSS.escape(keep.edit)}"]`);});
    $('[data-notes]',host)?.addEventListener('input',e=>{keep.notes.set(i.id,e.target.value);touch();});
    $$('[data-open]',host).forEach(b=>b.onclick=()=>ctx.openDetail(b.dataset.open));
    $$('[data-wait]',host).forEach(b=>b.onclick=()=>{const d=dated(b.dataset.wait);ctx.waitlist.offerJoin({roomCode:d.waitlistRoom,startsAt:d.startsAt,durationMinutes:i.durationMinutes,clientCount:d.clientCount},{onJoined:()=>presale(main,{again:true})});});
    const recount=async(list,n)=>{touch();for(const d of list)keep.counts.set(d.rightId,n);$$('button,select,input',host).forEach(x=>x.disabled=true);
      try{merge(p,(await api(scoped('/residency/presale/quote'),{method:'POST',body:{items:list.map(d=>({rightId:d.rightId,clientCount:n}))}})).dates);keep.edit=null;redraw();}catch(e){redraw();errorBox($('[data-error]',host),e);}};
    $$('[data-count]',host).forEach(x=>x.onchange=()=>recount([dated(x.dataset.count)],Number(x.value)));
    $('[data-count-all]',host)?.addEventListener('change',e=>{if(e.target.value)recount(chosen.length?chosen:free,Number(e.target.value));});
    $('[data-book]',host)?.addEventListener('click',async e=>{
      const button=e.currentTarget;if(button.disabled)return;$$('button,select,input,textarea',host).forEach(x=>x.disabled=true);button.textContent='Оформляем…';
      if(!keep.keys.has(i.id))keep.keys.set(i.id,key());const notes=(keep.notes.get(i.id)||'').trim();
      try{const r=await api(scoped('/residency/presale/book'),{method:'POST',body:{requestKey:keep.keys.get(i.id),...(notes?{notes}:{}),items:chosen.map(d=>({rightId:d.rightId,clientCount:d.clientCount,roomCode:d.roomCode,alternativeAccepted:Boolean(d.alternative),amountMinor:d.amountMinor,chargeMinor:d.chargeMinor,configurationRevisionId:d.configurationRevisionId}))}});
        keep.keys.delete(i.id);keep.done.set(i.id,r);toast(r.created?`Создано: ${rentals(r.created)}`:'Аренды не созданы. Проверь даты.');await presale(main,{again:true});$(`[data-int="${CSS.escape(i.id)}"]`,main)?.scrollIntoView({block:'start'});
      }catch(error){
        if(error.code==='RESIDENT_PRESALE_CLOSED'){toast(error.message);return presale(main,{again:true});}
        // No answer: the same key stays, so a repeat returns the rentals that were already made.
        redraw();errorBox($('[data-error]',host),error.status?error:new Error('Нет ответа от студии. Нажми еще раз: уже созданные аренды не повторятся.'));
        if(error.status&&error.status<500)keep.keys.delete(i.id);
      }
    });
  }

  // ---- Owner and administrator ----
  const monthPick=(list,value)=>list.length?`<label class="rs-month">Месяц<select id="rs-month">${list.map(m=>option(m.month,cap(monthName(m.month)),m.month===value)).join('')}</select></label>`:'';
  async function staffCard(host){
    if(!host)return;
    try{const c=await api(scoped('/residency/card'));const own=$('#home-residency'),top=$('#home-residency-top');if(!own||!top)return;
      const owner=(ctx.session.membership?.roles||[]).some(r=>(r.code||r)==='owner');if(c.status==='off'&&!owner){own.hidden=true;return;}
      const target=c.action?top:own;own.hidden=c.action;top.hidden=!c.action;
      const status={off:'Отключено',idle:`Расчет — ${moment(c.next.reviewAt)}`,pending:'Ждет согласования',changed:'Черновик изменен — согласуйте заново',approved:'Согласовано',published:'Опубликовано, идет предзапись',closed:'Предзапись завершена',missed:'Предзапись не открывалась',error:`Ошибка: ${c.error}`}[c.status];
      const numbers=c.month?`${c.residents} ${plural(c.residents,'резидент','резидента','резидентов')} · ${dates(c.dates)} для предзаписи${c.unavailable?` · недоступно: ${c.unavailable}`:''}${c.unresolved?` · конфликтов: ${c.unresolved}`:''}`:'';
      target.innerHTML=c.action?`<div class="section-head"><h2>Резидентство</h2><span class="rs-chip is-wait">${esc(status)}</span></div><p>${cap(esc(monthName(c.month)))}: ${numbers}</p><p class="small muted">Предзапись откроется ${esc(moment(c.publishAt))}.</p><a class="button primary" href="#/residency">Проверить и согласовать</a>`
        :`<span class="nt-card-ico rs-ico">${SUN}</span><span class="nt-card-text"><strong>Резидентство${c.month?` · ${esc(monthName(c.month))}`:''}</strong><span>${esc(status)}${numbers?`<br>${numbers}`:''}</span></span><span class="chev" aria-hidden="true">›</span>`;
    }catch{host.hidden=true;}
  }
  const weeksStrip=i=>i.weeks?.length?`<ol class="rs-weeks" aria-label="Недели расчета">${[...i.weeks].sort((a,b)=>a.date.localeCompare(b.date)).map(w=>`<li class="is-${w.result}"><span aria-hidden="true">${w.result==='held'?'✓':w.result==='excluded'?'И':'–'}</span><span class="sr-only">${esc(dayMonth(w.date))}: ${w.result==='held'?'состоялась':w.result==='excluded'?'исключена':'пропуск'}</span></li>`).join('')}</ol>`:'';
  const percent=s=>s?.counted?`${(Math.round(s.held/s.counted*1000)/10).toString().replace('.',',')}%`:'—';
  const statLine=s=>s?`<p class="small muted">Регулярность ${percent(s)}: ${s.held} из ${s.counted} · исключено ${s.excluded} · пропусков ${s.missed} · за последние недели ${s.recent}</p>`:'<p class="small muted">Без истории аренд</p>';
  function weekRows(i,trainerId,again){return `<ul class="rs-dates">${[...(i.weeks||[])].sort((a,b)=>b.date.localeCompare(a.date)).map(w=>`<li><span>${esc(dayMonth(w.date))}</span><span class="rs-week-act">${w.bookingId?`<button type="button" class="text-button" data-booking-open="${esc(w.bookingId)}">${w.result==='held'?'Состоялась':w.result==='excluded'?'Исключена':'Пропуск'}</button>`:w.result==='excluded'?'Исключена':'Пропуск'}${w.comment?` <span class="small muted">${esc(w.comment)}</span>`:''}${w.result==='missed'&&!w.bookingId&&again?`<button type="button" class="text-button" data-skip="${esc(w.date)}" data-key="${esc(i.key)}">Отметить уважительный пропуск</button>`:''}</span></li>`).join('')}</ul>`;}
  const wireBookings=root=>$$('[data-booking-open]',root).forEach(b=>b.onclick=()=>ctx.openDetail(b.dataset.bookingOpen));
  const looseCard=list=>`<details class="card"><summary>Нужно проверить число клиентов · ${list.length}</summary><p class="small muted">Эти аренды не вошли в расчет: по числу клиентов нельзя определить категорию.</p><ul class="rs-dates">${list.map(u=>`<li><span>${esc(u.trainerName)}</span><span class="small">${esc(roomName(u.roomCode))}${u.startsAt?` · ${esc(dayOf(u.startsAt))}`:''}</span></li>`).join('')}</ul></details>`;
  const assignmentsCard=(v,owner)=>!owner||!v.assignments?.length?'':`<section class="card"><h2 class="card-label">Назначенные часы на несколько месяцев</h2><ul class="rs-rows">${v.assignments.map(a=>`<li class="rs-row"><div class="entry-row"><strong>${esc(a.trainerName)}</strong><button type="button" class="text-button" data-unassign="${esc(a.id)}">Отменить</button></div><p class="small">${DAYS[a.weekday]}, ${span(a)} · ${esc(a.roomCode?roomName(a.roomCode):a.groupLabel)} · ${clients(a.clientCount)}</p><p class="small muted">${esc(monthName(a.monthFrom))}${a.monthTo!==a.monthFrom?` — ${esc(monthName(a.monthTo))}`:''} · ${esc(a.reason)}</p></li>`).join('')}</ul></section>`;
  function wireAssignments(host,v,again){$$('[data-unassign]',host).forEach(b=>b.onclick=async()=>{if(!confirm('Отменить назначение для следующих расчетов? Уже рассчитанный месяц не изменится.'))return;b.disabled=true;try{await api(scoped(`/residency/assignments/${b.dataset.unassign}/cancel`),{method:'POST',body:{}});toast('Назначение отменено.');again();}catch(e){b.disabled=false;toast(e.message);}});}
  const addMonths=(m,n)=>{const d=noon(m);d.setUTCMonth(d.getUTCMonth()+n);return d.toISOString().slice(0,10);};

  // ---- The trainer's card seen by staff ----
  async function trainerTab(host,trainer){
    host.innerHTML=loading;const again=()=>trainerTab(host,trainer);let me;try{me=await api(scoped(`/residency/trainers/${trainer.id}`));}catch(e){return fail(host,e,again);}
    if(!host.isConnected)return;const owner=me.role==='owner',c=me.current;
    host.innerHTML=`<section class="card"><div class="section-head"><h2>${!me.enabled?'Программа отключена':c?`Резидент · ${esc(monthName(c.month))}`:'Постоянных часов сейчас нет'}</h2></div>${c?`<p class="small muted">Открыто ${dates(c.total)} · забронировано ${c.booked}${c.open?` · предзапись до ${esc(moment(c.openAt))}`:''}</p>${intervalCards(c)}`:me.enabled?`<p class="small muted">Следующий пересмотр — ${esc(dayOf(me.next.reviewAt))}.</p>`:''}${owner?`<div class="action-row"><button type="button" class="secondary" id="rs-assign">Добавить постоянные часы</button><a class="button secondary" href="#/residency">Все резиденты</a></div>`:''}</section>
      ${me.assignments.length?assignmentsCard(me,owner):''}
      <section class="card"><h2 class="card-label">Повторяющиеся часы</h2>${me.progress.length?`<ul class="rs-list">${me.progress.map(p=>`<li class="rs-progress"><div class="entry-row"><strong>${DAYS[p.weekday]}, ${span(p)}</strong><span>${p.held} из ${p.target}</span></div><div class="rs-bar"><span style="width:${p.percent}%"></span></div><p class="small muted">${esc(p.groupLabel)} · ${esc(p.label)}</p>${weeksStrip(p)}${statLine(p.stats)}<details class="rs-more"><summary>По неделям</summary>${weekRows(p,trainer.id,again)}</details></li>`).join('')}</ul>`:'<p class="small muted">Повторов пока нет.</p>'}</section>
      <section class="card"><h2 class="card-label">История резидентства</h2>${historyList(me.history)}</section>`;
    wireRegularity(host);wireBookings(host);wireAssignments(host,me,again);
    $('#rs-assign')?.addEventListener('click',()=>ownerUI.addHours(trainer.id,again));
    $$('[data-skip]',host).forEach(b=>b.onclick=()=>{const p=me.progress.find(x=>x.key===b.dataset.key);
      modal('Уважительный пропуск',`<form id="rs-skip" class="compact-form"><p>${esc(trainer.name)}<br>${esc(dayMonth(b.dataset.skip))}, ${span(p)} · ${esc(p.groupLabel)}</p><label>Причина<input name="comment" minlength="3" maxlength="1000" required></label><label class="check-row"><input type="checkbox" name="excluded" required><span>Не учитывать эту неделю в статистике резидентства</span></label><p class="small muted">Аренда не создается.</p><div id="rs-skip-error" class="error" hidden></div><div class="dialog-footer"><button type="submit" class="primary">Сохранить</button></div></form>`);
      $('#rs-skip').onsubmit=async e=>{e.preventDefault();const f=e.currentTarget;busy(f,true);try{await api(scoped('/residency/skips'),{method:'POST',body:{trainerId:trainer.id,date:b.dataset.skip,startMinute:p.startMinute,durationMinutes:p.durationMinutes,group:p.group,comment:f.elements.comment.value.trim()}});closeModal();toast('Пропуск отмечен.');again();}catch(error){errorBox($('#rs-skip-error'),error);}finally{if(f.isConnected)busy(f,false);}};});
  }

  // ---- §10.2: the marks of a cancelled rental ----
  const MARKS=[['ordinary','Обычная отмена'],['valid','По уважительной причине'],['technical','Техническая отмена с восстановлением той же аренды']];
  const markFields=m=>`<label>Причина отмены<select data-m="reasonCode">${MARKS.map(([k,l])=>option(k,l,k===m.reasonCode)).join('')}</select></label><label class="check-row"><input type="checkbox" data-m="excluded"${m.excluded?' checked':''}><span>Не учитывать в статистике резидентства</span></label><label>Служебный комментарий<input data-m="comment" maxlength="1000" value="${esc(m.comment)}"></label><label data-restored>Номер восстановленной аренды <span class="optional">если есть</span><input data-m="restoredBookingId" value="${esc(m.restoredBookingId||'')}"></label>`;
  const readMark=host=>{const g=k=>$(`[data-m="${k}"]`,host),reasonCode=g('reasonCode').value;return {reasonCode,excluded:g('excluded').checked,comment:g('comment').value.trim(),restoredBookingId:reasonCode==='technical'&&g('restoredBookingId').value.trim()||null};};
  const wireMark=host=>{const r=$('[data-m="reasonCode"]',host),sync=()=>{$('[data-restored]',host).hidden=r.value!=='technical';};r.onchange=sync;sync();};
  const markChanged=m=>m.reasonCode!=='ordinary'||m.excluded||m.comment;
  async function bookingMark(host,b){
    if(!host||!staff||b.status!=='cancelled'||!b.trainerId)return;
    let m;try{m=(await api(scoped(`/bookings/${b.id}/residency-mark`))).mark;}catch{return;}if(!host.isConnected)return;
    const draw=(m,saved=false)=>{host.innerHTML=`<details class="note rs-mark"${saved||markChanged(m)?' open':''}><summary><h3>Резидентство</h3></summary><div class="compact-form">${markFields(m)}<p class="small muted">Отметка влияет только на регулярность. Деньги и статус аренды не изменятся.${m.author?`<br>Сохранено: ${esc(m.author)}, ${esc(moment(m.updatedAt))}`:''}</p><div class="error" data-err hidden></div><button type="button" class="secondary" data-save>Сохранить</button></div></details>`;wireMark(host);
      $('[data-save]',host).onclick=async e=>{const btn=e.currentTarget;btn.disabled=true;clearError($('[data-err]',host));try{const r=await api(scoped(`/bookings/${b.id}/residency-mark`),{method:'PUT',body:readMark(host)});toast('Отметка сохранена.');draw(r.mark,true);}catch(error){errorBox($('[data-err]',host),error);btn.disabled=false;}};};
    draw(m);
  }
  function cancelMark(host,b){if(!host||!staff||!b.trainerId)return;host.innerHTML=`<details class="note rs-mark"><summary><h3>Резидентство</h3></summary><div class="compact-form">${markFields({reasonCode:'ordinary',excluded:false,comment:'',restoredBookingId:''})}<p class="small muted">Отметка влияет только на регулярность, не на удержание.</p></div></details>`;wireMark(host);}
  // Before the cancellation: a mark without a comment must not surprise after it.
  function cancelMarkCheck(host){if(!host?.firstChild)return null;const m=readMark(host);if((m.excluded||m.reasonCode!=='ordinary')&&m.comment.length<3)throw new Error('Укажите комментарий к отметке резидентства.');return markChanged(m)?m:null;}
  async function saveCancelMark(id,mark){if(!mark)return;try{await api(scoped(`/bookings/${id}/residency-mark`),{method:'PUT',body:mark});}catch(e){toast(`Аренда отменена, но отметка резидентства не сохранена: ${e.message}`);}}
  function bookingLines(b){const r=b.resident;return r?`<div><dt>Источник</dt><dd>Резидентство · ${esc(monthName(r.month))}</dd></div>${r.alternative?`<div><dt>Зал</dt><dd>${esc(roomName(r.actualRoom))} вместо ${esc(roomName(r.originalRoom))}, по тарифу ${esc(roomName('REFORMER_1'))}</dd></div>`:''}`:'';}

  // ---- §11: analytics ----
  let anDetail='';
  async function analytics(host,state){
    host.innerHTML='<p role="status" class="muted">Считаем…</p>';const first=d=>`${d.slice(0,7)}-01`;let a;
    try{const from=first(state.from),to=first(state.to);a=await api(scoped(`/residency/analytics?${new URLSearchParams({from:state.compare?addMonths(from,-1):from,to})}`));}catch(e){return fail(host,e,()=>analytics(host,state));}
    if(!host.isConnected)return;if(!a.months.length){host.innerHTML='<section class="card"><p class="muted">За эти месяцы нет опубликованного резидентства. Показатели относятся к месяцу аренд, а не к дате публикации.</p></section>';return;}
    const pc=v=>v===null?'—':`${String(v).replace('.',',')}%`,h=v=>`${String(v).replace('.',',')} ч`,cols=a.months;
    const rows=[['Резиденты',m=>m.residents],['Новые / сохранили / выбыли',m=>m.newResidents===null?'—':`${m.newResidents} / ${m.kept} / ${m.left}`],['Постоянные интервалы',m=>m.intervals],['Часов в неделю',m=>h(m.hoursPerWeek)],['Открыто дат',m=>`${m.granted} · ${h(m.grantedHours)}`,'Опубликованные права без отозванных'],['  по регулярности',m=>`${m.auto.dates} · ${h(m.auto.hours)}`],['  назначено владельцем',m=>`${m.manual.dates} · ${h(m.manual.hours)}`],
      ['Забронировано в предзапись',m=>`${m.early.dates} · ${pc(m.early.share)}`,'Уникальные даты, доля от открытых'],['Будущие аренды',m=>m.upcoming],['Состоялось',m=>m.held],['Доля состоявшихся',m=>pc(m.heldShare),'От дат, которые уже наступили'],['Не пришли',m=>m.noShow],['Отмены',m=>m.cancelled],['  из них уважительные',m=>m.excused],['Не использовано после открытия',m=>m.unused],['Еще можно забронировать',m=>m.free],['Не открыты: нет зала',m=>m.unavailable],['Отозвано',m=>m.revoked],['SPLIT вместо REFORMER 1',m=>m.alternatives],['Заявки в лист ожидания',m=>m.waitlist],['Начислено за аренды',m=>money(m.chargeMinor,currency)]];
    const month=cols.some(m=>m.month===anDetail)?anDetail:cols.at(-1).month,list=a.rows.filter(r=>r.month===month),cur=cols.find(m=>m.month===month);
    host.innerHTML=`<section class="card"><h2 class="card-label">По месяцам аренд</h2><div class="rs-table"><table class="rs-an"><thead><tr><th scope="col">Показатель</th>${cols.map(m=>`<th scope="col">${cap(esc(monthName(m.month)))}</th>`).join('')}</tr></thead><tbody>${rows.map(([l,f,tip])=>`<tr${l.startsWith(' ')?' class="is-sub"':''}><th scope="row">${esc(l.trim())}${tip?`<span class="small muted">${esc(tip)}</span>`:''}</th>${cols.map(m=>`<td>${esc(f(m))}</td>`).join('')}</tr>`).join('')}</tbody></table></div></section>
      <section class="card"><div class="section-head"><h2 class="card-label">Даты и аренды · ${list.length}</h2><button type="button" class="text-button" id="rs-csv">Скачать CSV</button></div>${monthPick(cols,month)}<p class="small muted">Залы: ${Object.entries(cur.rooms).map(([r,n])=>`${esc(roomName(r))} — ${n}`).join(', ')||'аренд пока нет'}. Группы: ${GROUP_OPTIONS.filter(([k])=>cur.groups[k]).map(([k,l])=>`${l} — ${cur.groups[k]}`).join('; ')}.</p><ul class="rs-dates rs-an-list">${list.map(r=>`<li><span><strong>${esc(r.trainerName)}</strong><span class="small muted">${esc(dayMonth(r.date))}, ${span(r)}</span></span><span>${r.bookingId?`<button type="button" class="text-button" data-booking-open="${esc(r.bookingId)}">${DATE_STATE[r.state]}</button>`:DATE_STATE[r.state]}${r.roomCode?`<span class="small muted">${esc(roomName(r.roomCode))}${r.alternative?', замена':''}</span>`:''}</span></li>`).join('')}</ul></section>`;
    wireBookings(host);$('#rs-month')?.addEventListener('change',e=>{anDetail=e.target.value;analytics(host,state);});
    $('#rs-csv').onclick=()=>{const cell=v=>`"${String(v??'').replace(/^[=+\-@]/,"'$&").replace(/"/g,'""')}"`,csv=[['Месяц','Дата','Время','Тренер','Группа','Источник','Состояние','Зал','Замена','Начислено, руб.'],...a.rows.map(r=>[r.month.slice(0,7),r.date,span(r),r.trainerName,r.groupLabel,r.source==='manual'?'назначено':'авто',DATE_STATE[r.state],r.roomCode?roomName(r.roomCode):'',r.alternative?'да':'',r.chargeMinor===null?'':r.chargeMinor/100])].map(x=>x.map(cell).join(';')).join('\r\n'),url=URL.createObjectURL(new Blob(['\ufeff',csv],{type:'text/csv'})),link=document.createElement('a');link.href=url;link.download=`residency-${cols[0].month.slice(0,7)}-${cols.at(-1).month.slice(0,7)}.csv`;link.click();setTimeout(()=>URL.revokeObjectURL(url),5000);};
  }
  const ownerUI=createResidencyOwner(ctx,{clock,span,dayMonth,monthName,cap,moment,dayOf,roomName,dates,clients,fail,loading,wireBookings,percent,addMonths,looseCard});
  const section=main=>staff?ownerUI.section(main):ctx.navigate('profile?tab=residency');
  return {homeCard,campaign,profileTab,presale,staffCard,section,trainerTab,bookingMark,cancelMark,cancelMarkCheck,saveCancelMark,bookingLines,analytics,today:()=>dateKey(new Date(),zone)};
}
