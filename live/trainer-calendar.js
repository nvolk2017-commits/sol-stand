import {api,scoped} from './api.js';
import {$,$$,esc,key,money,dateKey,time,fullDate,zonedISO,toast,errorBox,clearError,plural,hoursText,bookingCard,ROOM_PHOTOS,backButton,techNote} from './ui.js';
import {payMethods,payButtonText} from './pay-methods.js';

// 07.10.2026: the trainer's calendar — a month with own bookings marked, the
// bookings of the chosen day, and booking as a sequence of screens:
// room → date, clients, duration, time → check → payment → result.
const MONTHS=['Январь','Февраль','Март','Апрель','Май','Июнь','Июль','Август','Сентябрь','Октябрь','Ноябрь','Декабрь'];
const WEEK=['ПН','ВТ','СР','ЧТ','ПТ','СБ','ВС'];
const addMonths=(ym,n)=>{const [y,m]=ym.split('-').map(Number);const d=new Date(Date.UTC(y,m-1+n,1));return `${d.getUTCFullYear()}-${String(d.getUTCMonth()+1).padStart(2,'0')}`;};
const clientsText=n=>`${n} ${plural(n,'клиент','клиента','клиентов')}`;
const dayTitle=date=>new Intl.DateTimeFormat('ru-RU',{day:'numeric',month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(`${date}T12:00:00Z`));

export function createTrainerCalendar(ctx){
  const zone=ctx.config.studio.timezone,currency=ctx.config.currencyCode;
  const today=()=>dateKey(new Date(),zone);
  const state={month:today().slice(0,7),selected:today(),bookings:[],tab:'mine'};
  let host=null,generation=0;
  // 08.10.2026: each booking screen is a history entry, so the iPhone «swipe
  // back» returns to the previous screen instead of leaving the booking.
  let active=null;
  window.addEventListener('popstate',e=>{
    if(!active)return;
    const st=e.state;
    if(st?.wz&&st.id===active.id&&!active.done)active.steps[st.wz]?.();
    else{active=null;if(['#/calendar','#/waitlist'].includes(location.hash)&&$('#main'))mount($('#main'),{tab:location.hash==='#/waitlist'?'waitlist':'mine'});}
  });

  // ---- Month grid (shared by the calendar and the booking date) ----
  function month(ym,{selected,marked=new Set(),minDate=null,prefix}){
    const [y,m]=ym.split('-').map(Number),first=new Date(Date.UTC(y,m-1,1)),days=new Date(Date.UTC(y,m,0)).getUTCDate(),lead=(first.getUTCDay()+6)%7,now=today();
    const cells=Array.from({length:lead},()=>'<span></span>').concat(Array.from({length:days},(_,i)=>{const d=`${ym}-${String(i+1).padStart(2,'0')}`,off=minDate&&d<minDate;
      return `<button type="button" class="tc-day${marked.has(d)?' is-marked':''}${d===selected?' is-selected':''}${d===now?' is-today':''}" data-${prefix}-day="${d}"${off?' disabled':''} aria-pressed="${d===selected}" aria-label="${esc(dayTitle(d))}${marked.has(d)?', есть бронирования':''}">${i+1}</button>`;}));
    const canBack=!minDate||ym>minDate.slice(0,7);
    return `<div class="tc-month"><div class="tc-month-head"><button type="button" class="tc-nav" data-${prefix}-month="-1" aria-label="Предыдущий месяц"${canBack?'':' disabled'}>‹</button><strong>${MONTHS[m-1]} ${y} г.</strong><button type="button" class="tc-nav" data-${prefix}-month="1" aria-label="Следующий месяц">›</button></div><div class="tc-week">${WEEK.map(w=>`<span>${w}</span>`).join('')}</div><div class="tc-grid">${cells.join('')}</div></div>`;
  }

  // ---- Calendar screen ----
  // 12.10.2026, §6: «Мои бронирования | Лист ожидания».
  async function mount(container,{tab,focus=null}={}){
    host=container;active=null;
    if(ctx.focusDate){state.selected=ctx.focusDate;state.month=ctx.focusDate.slice(0,7);ctx.focusDate=null;}
    state.tab=tab||'mine';
    // ТЗ 15.11.2026: the tabs sit under the month; both show the chosen date.
    // A notification (focus) or «Мои бронирования» opens the whole waitlist.
    // ТЗ 15.11.2026: «Все» — every upcoming record of the tab; the mode (a date
    // or «Все») is kept when switching tabs; choosing a date turns it off.
    if(state.tab==='waitlist'&&(focus||ctx.waitlistAll))state.all=true;ctx.waitlistAll=false;state.focus=focus;
    container.innerHTML=`<div class="tc"><div id="tc-month"></div><div class="seg tc-seg" role="tablist" aria-label="Календарь"><a role="tab" href="#/calendar" aria-selected="${state.tab==='mine'}">Мои бронирования</a><a role="tab" href="#/waitlist" aria-selected="${state.tab==='waitlist'}">Лист ожидания</a></div><div class="tc-mode"><button type="button" class="tc-all" id="tc-all" aria-pressed="${Boolean(state.all)}">Все</button></div><div id="tc-day"></div></div>`;
    $('#tc-all').onclick=()=>{state.all=!state.all;$('#tc-all').setAttribute('aria-pressed',String(state.all));draw();};
    await load();
    if(ctx.pendingWizard){const preset=ctx.pendingWizard;ctx.pendingWizard=null;wizard(preset);}
  }
  async function load(){
    const gen=++generation;draw();
    try{
      const from=zonedISO(`${state.month}-01`,'00:00',zone),to=zonedISO(`${addMonths(state.month,1)}-01`,'00:00',zone);
      const r=await api(scoped(`/calendar?${new URLSearchParams({from,to})}`));
      if(gen!==generation)return;state.bookings=r.bookings.filter(b=>b.trainerId===ctx.session.user.id);draw();
    }catch(e){if(gen===generation&&$('#tc-day'))$('#tc-day').innerHTML=`<div class="error" role="alert">${esc(e.message)}</div>`;}
  }
  function draw(){
    if(!host?.isConnected||!$('#tc-month'))return;
    const marked=new Set(state.bookings.filter(b=>b.status!=='cancelled').map(b=>dateKey(b.startsAt,zone)));
    $('#tc-month').innerHTML=month(state.month,{selected:state.all?null:state.selected,marked,prefix:'cal'});
    $('#tc-all')?.setAttribute('aria-pressed',String(Boolean(state.all)));
    if(state.tab==='waitlist'){
      if($('#tc-waitlist')&&$('#tc-day').dataset.key===`${state.selected}|${state.all}`){wireMonth();return;}
      $('#tc-day').dataset.key=`${state.selected}|${state.all}`;
      $('#tc-day').innerHTML=`<div class="day-head"><div><h2>${state.all?'Все заявки':esc(dayTitle(state.selected))}</h2><p class="small muted">Лист ожидания${state.all?' · предстоящие, от ближайших':''}</p></div></div><div id="tc-waitlist" class="wl-list"></div>`;
      ctx.waitlist.trainerList($('#tc-waitlist'),{focus:state.focus,date:state.all?null:state.selected,upcoming:Boolean(state.all)&&!state.focus,onAll:()=>{state.all=true;draw();}});state.focus=null;
      wireMonth();return;
    }
    delete $('#tc-day').dataset.key;
    if(state.all){allBookings();wireMonth();return;}
    const list=state.bookings.filter(b=>dateKey(b.startsAt,zone)===state.selected).sort((a,b)=>(a.status==='cancelled')-(b.status==='cancelled')||a.startsAt.localeCompare(b.startsAt));
    const active=list.filter(b=>b.status!=='cancelled').length;
    ctx.calendarDate=state.selected;
    $('#tc-day').innerHTML=`<div class="day-head"><div><h2>${esc(dayTitle(state.selected))}</h2><p class="small muted">${active?`${active} ${plural(active,'бронирование','бронирования','бронирований')}`:'Нет бронирований'}</p></div></div>${list.length?`<div class="b-list">${list.map(b=>bookingCard(b,zone)).join('')}</div>`:`<div class="tc-empty card"><span class="tc-empty-icon" aria-hidden="true"><svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="5.5" width="16" height="14.5" rx="2"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4"/></svg></span><h3>Нет бронирований</h3><p class="muted">На выбранную дату у тебя пока нет тренировок.</p></div>`}<button class="primary big" type="button" id="tc-book">Забронировать зал</button>`;
    wireMonth();
    $$('[data-booking]',$('#tc-day')).forEach(b=>b.onclick=()=>ctx.openDetail(b.dataset.booking));
    const book=()=>wizard({date:state.selected>=today()?state.selected:today()});
    $('#tc-book').onclick=book;
  }

  function wireMonth(){
    $$('[data-cal-day]').forEach(b=>b.onclick=()=>{state.selected=b.dataset.calDay;state.all=false;draw();});
    $$('[data-cal-month]').forEach(b=>b.onclick=()=>{state.month=addMonths(state.month,Number(b.dataset.calMonth));const first=`${state.month}-01`;state.selected=state.month===today().slice(0,7)?today():first;load();});
  }
  // «Мои бронирования» → «Все»: every upcoming rental, nearest first.
  async function allBookings(){
    const gen=generation,box=$('#tc-day');
    box.innerHTML=`<div class="day-head"><div><h2>Все бронирования</h2><p class="small muted">Предстоящие, от ближайших</p></div></div><p role="status" class="muted">Загружаем…</p>`;
    try{
      let cursor=null,list=[];
      for(let i=0;i<10;i++){const p=new URLSearchParams({status:'upcoming',...(cursor?{cursor}:{})});const r=await api(scoped(`/my-bookings?${p}`));list=list.concat(r.bookings);cursor=r.nextCursor;if(!cursor)break;}
      if(gen!==generation||!state.all||state.tab!=='mine'||!box.isConnected)return;
      list.sort((a,b)=>a.startsAt.localeCompare(b.startsAt));
      box.innerHTML=`<div class="day-head"><div><h2>Все бронирования</h2><p class="small muted">${list.length?`${list.length} ${plural(list.length,'предстоящее','предстоящих','предстоящих')}, от ближайших`:'Предстоящих бронирований нет'}</p></div></div>${list.length?`<div class="b-list">${list.map(b=>bookingCard(b,zone)).join('')}</div>`:'<div class="tc-empty card"><h3>Нет предстоящих бронирований</h3><p class="muted">Забронируйте зал — бронь появится здесь.</p></div>'}<button class="primary big" type="button" id="tc-book">Забронировать зал</button>`;
      $$('[data-booking]',box).forEach(b=>b.onclick=()=>ctx.openDetail(b.dataset.booking));
      $('#tc-book').onclick=()=>wizard({date:today()});
    }catch(e){if(box.isConnected)box.innerHTML=`<div class="error" role="alert">${esc(e.message)}</div>`;}
  }

  // ---- Booking: a sequence of screens in the main area ----
  function wizard(preset={}){
    const main=$('#main');if(!main)return;
    const base=preset.waitlistEntryId?'#/waitlist':'#/calendar';
    if(location.hash!==base)history.replaceState(null,'',`${location.pathname}${base}`);
    ctx.setNav?.('calendar');
    const rooms=ctx.config.rooms.filter(r=>r.active);
    const w={roomCode:rooms.some(r=>r.code===preset.roomCode)?preset.roomCode:'',date:preset.date&&preset.date>=today()?preset.date:today(),
      month:'',clientCount:Number(preset.clientCount)||1,durationMinutes:Number(preset.durationMinutes)||0,startsAt:preset.startsAt||'',notes:'',quote:null,options:[],requestKey:key(),
      // §6: confirming the slot held from the waitlist — the selection is fixed.
      hold:preset.waitlistEntryId||null};
    w.month=w.date.slice(0,7);
    const services=()=>ctx.config.services.filter(s=>s.roomCode===w.roomCode);
    const range=code=>{const list=ctx.config.services.filter(s=>s.roomCode===code);return list.length?{min:Math.min(...list.map(s=>s.minPartySize||1)),max:Math.max(...list.map(s=>s.maxPartySize||1))}:{min:1,max:rooms.find(r=>r.code===code)?.physicalMaxCapacity||1};};
    const capacity=code=>{const {min,max}=range(code);return min===max?clientsText(max):`До ${max} ${plural(max,'клиента','клиентов','клиентов')}`;};
    const id=key(),go=step=>{history.pushState({wz:step,id,solDepth:(history.state?.solDepth??0)+1},'',location.href);steps[step]();};
    // «← Назад» works like the swipe: one history step back.
    const screen=(title,body)=>{main.innerHTML=`<div class="wizard"><div class="title-row">${backButton()}<h1 class="wizard-title">${esc(title)}</h1></div>${body}</div>`;window.scrollTo({top:0});$('.wizard .back-btn').onclick=()=>history.back();};

    function pickRoom(){
      screen('Выберите зал',`<div class="room-pick-list">${rooms.map(r=>`<button type="button" class="room-pick${r.code===w.roomCode?' is-selected':''}" data-room="${esc(r.code)}">${ROOM_PHOTOS[r.code]?`<img src="${ROOM_PHOTOS[r.code]}" alt="" loading="lazy">`:'<span class="room-pick-blank"></span>'}<span><strong>${esc(r.name)}</strong><span class="muted">${esc(capacity(r.code))}</span></span></button>`).join('')}</div>`);
      $$('[data-room]').forEach(b=>b.onclick=()=>{if(w.roomCode!==b.dataset.room){w.roomCode=b.dataset.room;w.startsAt='';w.durationMinutes=0;}go('choose');});
    }

    function choose(){
      const list=services(),{min,max}=range(w.roomCode);
      w.clientCount=Math.max(min,Math.min(max,w.clientCount));
      const fits=list.filter(s=>w.clientCount>=(s.minPartySize||1)&&w.clientCount<=(s.maxPartySize||max)).map(s=>s.durationMinutes).sort((a,b)=>a-b);
      if(!fits.includes(w.durationMinutes))w.durationMinutes=fits.includes(60)?60:fits.includes(55)?55:fits[0]||0;
      const room=rooms.find(r=>r.code===w.roomCode);
      screen(room?.name||'Бронирование',`<section class="card wz-card"><h2 class="wz-label">Дата</h2><div id="wz-month"></div></section>
        <section class="card wz-card"><h2 class="wz-label">Количество клиентов</h2><div class="chips">${Array.from({length:max-min+1},(_,i)=>min+i).map(n=>`<button type="button" class="chip-option" data-clients="${n}" aria-pressed="${n===w.clientCount}">${clientsText(n)}</button>`).join('')}</div></section>
        <section class="card wz-card"><h2 class="wz-label">Продолжительность</h2><div class="chips">${fits.map(d=>`<button type="button" class="chip-option" data-duration="${d}" aria-pressed="${d===w.durationMinutes}">${esc(hoursText(d))}</button>`).join('')||'<p class="muted">Для этого числа клиентов нет подходящей длительности.</p>'}</div>${ctx.config.bufferMinutes?`<p class="small muted wz-note">+ ${ctx.config.bufferMinutes} технических минут на подготовку зала</p>`:techNote(ctx.config)}</section>
        <section class="card wz-card"><h2 class="wz-label">Время</h2><div id="wz-slots" class="slot-grid"><p role="status" class="muted">Ищем свободное время…</p></div></section>
        <section class="card wz-card"><label class="wz-notes">Комментарий для студии <span class="optional">необязательно</span><textarea name="notes" rows="3" maxlength="1000" placeholder="Например: нужен дополнительный инвентарь">${esc(w.notes)}</textarea></label></section>
        <div id="wz-error" class="error" hidden></div>
        <button type="button" class="primary big" id="wz-next" disabled>Продолжить</button>`);
      const drawMonth=()=>{$('#wz-month').innerHTML=month(w.month,{selected:w.date,minDate:today(),prefix:'wz'});
        $$('[data-wz-day]').forEach(b=>b.onclick=()=>{w.date=b.dataset.wzDay;w.startsAt='';drawMonth();slots();});
        $$('[data-wz-month]').forEach(b=>b.onclick=()=>{w.month=addMonths(w.month,Number(b.dataset.wzMonth));drawMonth();});};
      drawMonth();
      $$('[data-clients]').forEach(b=>b.onclick=()=>{w.clientCount=Number(b.dataset.clients);w.startsAt='';w.notes=$('[name="notes"]').value;choose();});
      $$('[data-duration]').forEach(b=>b.onclick=()=>{w.durationMinutes=Number(b.dataset.duration);w.startsAt='';$$('[data-duration]').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));slots();});
      $('[name="notes"]').oninput=e=>{w.notes=e.target.value;};
      $('#wz-next').onclick=()=>{w.notes=$('[name="notes"]').value.trim();go('review');};
      slots();
    }
    let slotGen=0;
    async function slots(){
      const gen=++slotGen,box=$('#wz-slots'),next=$('#wz-next');if(!box)return;next.disabled=!w.startsAt;
      if(!w.durationMinutes){box.innerHTML='<p class="muted">Выберите длительность.</p>';return;}
      box.innerHTML='<p role="status" class="muted">Ищем свободное время…</p>';
      try{const r=await api(scoped(`/availability?${new URLSearchParams({date:w.date,roomCode:w.roomCode,durationMinutes:w.durationMinutes,clientCount:w.clientCount})}`));
        if(gen!==slotGen||!box.isConnected)return;
        if(w.startsAt&&!r.slots.some(s=>Date.parse(s.startsAt)===Date.parse(w.startsAt)))w.startsAt='';
        // §6: busy time is grey but can be tapped — to join the waitlist.
        const all=[...r.slots,...(r.busy||[])].sort((a,b)=>a.startsAt.localeCompare(b.startsAt));
        box.innerHTML=all.length?all.map(s=>s.busy?`<button type="button" class="slot-option is-busy${s.waitlisted?' is-waitlisted':''}" data-busy="${esc(s.startsAt)}" aria-label="${esc(time(s.startsAt,zone))} — занято${s.waitlisted?', вы в листе ожидания':', можно встать в лист ожидания'}">${esc(time(s.startsAt,zone))}${s.waitlisted?'<span class="slot-mark" aria-hidden="true">✓</span>':''}</button>`
          :`<button type="button" class="slot-option" data-start="${esc(s.startsAt)}" aria-pressed="${Date.parse(s.startsAt)===Date.parse(w.startsAt)}">${esc(time(s.startsAt,zone))}</button>`).join('')+(r.busy?.length?'<p class="small muted slot-legend">Серым — занято: нажмите, чтобы встать в лист ожидания.</p>':''):'<p class="muted slot-none">На эту дату нет свободного времени. Выберите другой день или длительность.</p>';
        $$('[data-start]',box).forEach(b=>b.onclick=()=>{w.startsAt=b.dataset.start;$$('[data-start]',box).forEach(x=>x.setAttribute('aria-pressed',String(x===b)));$('#wz-next').disabled=false;});
        $$('[data-busy]',box).forEach(b=>b.onclick=()=>{if(b.classList.contains('is-waitlisted')){toast('Вы уже в листе ожидания на это время. Статус — в календаре, вкладка «Лист ожидания».');return;}
          ctx.waitlist.offerJoin({roomCode:w.roomCode,startsAt:b.dataset.busy,durationMinutes:w.durationMinutes,clientCount:w.clientCount},{onJoined:slots});});
        if(!all.length&&r.dayStatus&&r.dayStatus!=='open')box.innerHTML=`<p class="muted">${r.dayStatus==='closed'?'В этот день студия закрыта.':'Этот день ещё не открыт для бронирования.'}</p>`;
        if(!all.length&&r.generalOpensAt)box.innerHTML=`<p class="muted">Общая запись на этот месяц откроется ${esc(fullDate(r.generalOpensAt,zone))}, ${time(r.generalOpensAt,zone)}. <a class="text-link" href="#/presale">Предзапись</a></p>`;
        next.disabled=!w.startsAt;
      }catch(e){if(gen===slotGen&&box.isConnected){box.innerHTML='';errorBox($('#wz-error'),e);}}
    }
    const selection=()=>({roomCode:w.roomCode,startsAt:w.startsAt,durationMinutes:w.durationMinutes,clientCount:w.clientCount,...(w.promo?{promoCode:w.promo}:{}),...(w.hold?{waitlistEntryId:w.hold}:{})});
    const endsAt=()=>new Date(Date.parse(w.startsAt)+w.durationMinutes*60000).toISOString();

    async function review(){
      screen('Проверьте данные','<p role="status" class="muted">Рассчитываем стоимость…</p>');
      try{const r=await api(scoped('/booking-preview'),{method:'POST',body:selection()});w.quote=r.quote;w.options=w.promo&&r.quote.discountMinor?[]:r.subscription?.options||[];}
      catch(e){if(w.promo){w.promo='';toast(`Промокод снят: ${e.message}`);return review();}screen('Проверьте данные',`<div class="error" role="alert">${esc(e.message)}</div><button type="button" class="secondary big" id="wz-retry">${w.hold?'К листу ожидания':'Выбрать другое время'}</button>`);$('#wz-retry').onclick=()=>w.hold?ctx.navigate('waitlist'):history.back();return;}
      const room=rooms.find(r=>r.code===w.roomCode),q=w.quote;
      screen('Проверьте данные',`${w.hold?'<p class="wl-note">Это время закреплено за вами из листа ожидания.</p>':''}<dl class="summary-card"><div><dt>Зал</dt><dd>${esc(room?.name||w.roomCode)}</dd></div><div><dt>Дата</dt><dd>${esc(dayTitle(w.date))}</dd></div><div><dt>Время</dt><dd>${time(w.startsAt,zone)}–${time(endsAt(),zone)}</dd></div><div><dt>Клиенты</dt><dd>${clientsText(w.clientCount)}</dd></div><div><dt>Длительность</dt><dd>${esc(hoursText(w.durationMinutes))}</dd></div>${q.discountMinor?`<div><dt>Скидка</dt><dd>−${money(q.discountMinor,currency)}</dd></div>`:''}<div><dt>Стоимость</dt><dd>${money(q.chargeMinor??q.amountMinor,currency)}</dd></div>${w.notes?`<div class="summary-note"><dt>Комментарий</dt><dd>${esc(w.notes)}</dd></div>`:''}</dl>${techNote(ctx.config)}${w.options[0]?`<dl class="summary-card sub-summary"><div class="summary-note"><dt>По абонементу «${esc(w.options[0].parts?.length>1?w.options[0].parts.map(p=>p.name).join('» и «'):w.options[0].name)}»</dt><dd>${ctx.config.bufferMinutes?`Занятие ${esc(hoursText(w.durationMinutes))} + ${ctx.config.bufferMinutes} технических минут — спишется ${esc(hoursText(w.options[0].minutes))}.`:`Спишется ${esc(hoursText(w.options[0].minutes))}${w.options[0].parts?.length>1?` (${w.options[0].parts.map(p=>`${esc(hoursText(p.minutes))} с «${esc(p.name)}»`).join(' и ')})`:''}.`} Останется ${w.options[0].parts?.length>1?w.options[0].parts.map(p=>`на «${esc(p.name)}» — ${esc(hoursText(p.remainingMinutes-p.minutes))}`).join(', '):esc(hoursText(w.options[0].remainingMinutes-w.options[0].minutes))}.</dd></div></dl>`:''}<section class="card wz-promo"><h2 class="wz-label">Промокод <span class="optional">необязательно</span></h2>${w.promo?`<div class="wz-promo-on"><code>${esc(w.promo)}</code><button type="button" class="text-button" id="wz-promo-off">Убрать</button></div>`:'<div id="wz-coupons"></div><div class="wz-promo-row"><input id="wz-promo-code" maxlength="32" autocapitalize="characters" autocomplete="off" aria-label="Промокод" placeholder="Введите промокод"><button type="button" class="secondary" id="wz-promo-go">Применить</button></div><div id="wz-promo-error" class="error" hidden></div>'}</section><button type="button" class="primary big" id="wz-pay">Перейти к оплате</button>`);
      // ТЗ 22.12.2026: a privilege coupon or a promo code; the server recounts the price at once.
      const usePromo=async code=>{const box=$('#wz-promo-error');clearError(box);w.promo=code.trim().toUpperCase();if(!w.promo)return;
        try{const r=await api(scoped('/booking-preview'),{method:'POST',body:selection()});if(!r.quote.discountMinor)throw new Error('Этот промокод не даёт скидку на выбранную аренду.');review();}catch(e){w.promo='';errorBox(box,e);}};
      $('#wz-promo-off')?.addEventListener('click',()=>{w.promo='';review();});
      $('#wz-promo-go')?.addEventListener('click',()=>usePromo($('#wz-promo-code').value));
      const cp=$('#wz-coupons');if(cp)api(scoped('/loyalty/coupons')).then(r=>{if(!cp.isConnected)return;const mine=r.coupons.filter(c=>c.status==='available');cp.innerHTML=mine.length?`<div class="chips">${mine.map(c=>`<button type="button" class="chip-option" data-coupon="${esc(c.code)}">${esc(c.name)} −${String(c.percent).replace('.',',')}%</button>`).join('')}</div>${w.options.length?'<p class="small muted">Купон не сочетается с абонементом.</p>':''}`:'';$$('[data-coupon]',cp).forEach(b=>b.onclick=()=>usePromo(b.dataset.coupon));}).catch(()=>{});
      $('#wz-pay').onclick=()=>go('pay');
    }

    async function pay(){
      if(!w.quote)return review();
      screen('Оплата','<p role="status" class="muted">Загружаем способы оплаты…</p>');
      let wallet={depositMinor:0,cashbackMinor:0};try{wallet=(await api(scoped('/wallets/me'))).wallet;}catch{}
      const q=w.quote,price=q.chargeMinor??q.amountMinor,room=rooms.find(r=>r.code===w.roomCode);
      // 12.10.2026, §7: details, method, total — three cards and «Оплатить N ₽».
      screen('Оплата',`<section class="card pay-card"><h2 class="card-label">Детали бронирования</h2><div class="pay-line"><span>Зал</span><span>${esc(room?.name||w.roomCode)}</span></div><div class="pay-line"><span>Дата и время</span><span>${esc(new Intl.DateTimeFormat('ru-RU',{day:'numeric',month:'long',timeZone:zone}).format(new Date(w.startsAt)))}, ${time(w.startsAt,zone)}–${time(endsAt(),zone)}</span></div><div class="pay-line"><span>Клиенты · длительность</span><span>${clientsText(w.clientCount)} · ${esc(hoursText(w.durationMinutes))}</span></div>${q.discountMinor?`<div class="pay-line"><span>Стоимость</span><span>${money(q.amountMinor,currency)}</span></div><div class="pay-line"><span>Скидка${w.promo?` · ${esc(w.promo)}`:''}</span><span>−${money(q.discountMinor,currency)}</span></div>`:''}</section>
        <section class="card pay-card"><h2 class="card-label">Способ оплаты</h2><p class="small muted pay-hint">Можно совместить: накопленные средства спишутся первыми, остаток — онлайн или наличными.</p><div id="wz-methods"></div></section>
        <section class="card pay-card"><h2 class="card-label">Итого</h2><div id="wz-total" aria-live="polite"></div></section>
        <section class="card wz-card"><h2 class="wz-label">Клиент <span class="optional">необязательно</span></h2><select id="wz-client-mode" aria-label="Клиент"><option value="none">Не указывать</option><option value="registered">Зарегистрированный клиент</option><option value="name">Вписать имя</option></select><div id="wz-client-box"></div></section><div id="wz-pay-error" class="error" hidden></div><button type="button" class="primary big" id="wz-confirm" disabled>Подтвердить бронирование</button><button type="button" class="secondary big wz-later" id="wz-later">Оплатить позже</button><p class="small muted wz-later-hint">Зал и время закрепятся за вами сразу. Оплатить можно потом в «Мои бронирования».</p>`);
      let sending=false;
      const label=p=>payButtonText(p,currency,'Подтвердить бронирование');
      const pm=payMethods($('#wz-methods'),{price,wallet,online:ctx.online?.available(),onlineMethods:ctx.online?.methods()||[],savedCards:ctx.online?.cards?.()||[],subscriptions:w.options,currency,summary:$('#wz-total'),onChange:p=>{const b=$('#wz-confirm');if(b&&!sending){b.disabled=!p.ready;b.textContent=label(p);}}});
      // ТЗ 03.11.2026 §3: the client is optional and never limits the booking.
      let wzClient=null;
      $('#wz-client-mode').onchange=e=>{const box=$('#wz-client-box');wzClient=null;box.innerHTML=e.target.value==='registered'?'<label class="search-field"><span class="sr-only">Поиск клиента</span><input type="search" id="wz-client-q" placeholder="Имя или телефон"></label><div id="wz-client-found"></div>':e.target.value==='name'?'<input id="wz-client-name" maxlength="100" placeholder="Имя клиента" aria-label="Имя клиента">':'';
        $('#wz-client-name')?.addEventListener('input',x=>{const v=x.target.value.trim();wzClient=v.length>=2?{name:v}:null;});
        $('#wz-client-q')?.addEventListener('input',async x=>{const q=x.target.value.trim();if(q.length<2)return;try{const r=await api(scoped(`/registered-clients?${new URLSearchParams({q})}`)),found=$('#wz-client-found');found.innerHTML=r.clients.map(c=>`<button type="button" class="tp-result" data-c="${esc(c.id)}">${esc(c.name)}${c.phone4?` · ${esc(c.phone4)}`:''}</button>`).join('')||'<p class="small muted">Никого не нашли.</p>';$$('[data-c]',found).forEach(b=>b.onclick=()=>{wzClient={id:b.dataset.c};found.innerHTML=`<p class="small">Выбран: ${esc(b.textContent)}</p>`;});}catch{}});};
      // ТЗ 15.11.2026: «Оплатить позже» — the booking is confirmed at once and waits for payment.
      $('#wz-later').onclick=async e=>{if(sending)return;const button=e.currentTarget;clearError($('#wz-pay-error'));
        sending=true;button.disabled=true;$('#wz-confirm').disabled=true;button.textContent='Бронируем…';
        try{
          const body={...selection(),notes:w.notes,source:'app',requestKey:w.requestKey,expectedQuote:{configurationRevisionId:q.configurationRevisionId,amountMinor:q.amountMinor,chargeMinor:q.chargeMinor}};
          let booking=(await api(scoped('/bookings'),{method:'POST',body})).booking;
          if(wzClient)try{await api(scoped(`/bookings/${booking.id}/attendees`),{method:'PUT',body:wzClient.id?{clientIds:[wzClient.id]}:{clientIds:[],names:[wzClient.name]}});booking=(await api(scoped(`/bookings/${booking.id}`))).booking;}catch(error){toast(`Зал забронирован, но клиента указать не удалось: ${error.message}`);}
          result(booking,{later:true});
        }catch(error){sending=false;button.disabled=false;button.textContent='Оплатить позже';const p=pm.plan();$('#wz-confirm').disabled=!p.ready;
          if(w.hold&&/HOLD_/.test(error.code||'')){toast(error.message);active.done=true;ctx.navigate('waitlist');return;}
          if(error.status===409&&/SLOT|CONFLICT|UNAVAILABLE|BUSY/.test(error.code||'')){toast(error.message||'Это время уже заняли. Выберите другое.');w.startsAt='';w.requestKey=key();w.quote=null;history.go(-2);return;}
          errorBox($('#wz-pay-error'),error);}
      };
      $('#wz-confirm').onclick=async e=>{if(sending)return;const p=pm.plan(),button=e.currentTarget;if(!p.ready)return;clearError($('#wz-pay-error'));
        sending=true;button.disabled=true;button.textContent='Бронируем…';
        try{
          let body={...selection(),notes:w.notes,source:'app'},expected=q;
          if(p.subscription){body={...body,useSubscription:true,subscriptionId:p.subscription.id};expected=(await api(scoped('/booking-preview'),{method:'POST',body:{...selection(),useSubscription:true,subscriptionId:p.subscription.id}})).quote;}
          body.expectedQuote={configurationRevisionId:expected.configurationRevisionId,amountMinor:expected.amountMinor,chargeMinor:expected.chargeMinor};body.requestKey=w.requestKey;
          let booking=(await api(scoped('/bookings'),{method:'POST',body})).booking;
          if(wzClient)try{await api(scoped(`/bookings/${booking.id}/attendees`),{method:'PUT',body:wzClient.id?{clientIds:[wzClient.id]}:{clientIds:[],names:[wzClient.name]}});booking=(await api(scoped(`/bookings/${booking.id}`))).booking;}catch(error){toast(`Зал забронирован, но клиента указать не удалось: ${error.message}`);}
          let left=booking.balanceDueMinor;const parts=[];
          for(const [method,amount] of [['cashback',p.cashbackMinor],['deposit',p.depositMinor]]){const take=Math.min(amount,left);if(take>0){parts.push({method,amountMinor:take});left-=take;}}
          if(parts.length){
            try{booking=(await api(scoped(`/bookings/${booking.id}/wallet-payments`),{method:'POST',body:{requestKey:key(),expectedVersion:booking.version,parts}})).booking;}
            catch(error){toast(`Зал забронирован, но списание с кошелька не прошло: ${error.message}`);}
          }
          if(p.restMethod==='online'&&booking.balanceDueMinor>=100){active.done=true;button.textContent='Переходим к оплате…';ctx.online.pay({purpose:'booking',bookingId:booking.id},button,p.onlineMethod,p.onlineExtra);return;}
          result(booking);
        }catch(error){sending=false;button.disabled=false;button.textContent=label(pm.plan());
          if(w.hold&&/HOLD_/.test(error.code||'')){toast(error.message);active.done=true;ctx.navigate('waitlist');return;}
          if(error.status===409&&/SLOT|CONFLICT|UNAVAILABLE|BUSY/.test(error.code||'')){toast(error.message||'Это время уже заняли. Выберите другое.');w.startsAt='';w.requestKey=key();w.quote=null;history.go(-2);return;}
          errorBox($('#wz-pay-error'),error);}
      };
    }

    function result(b,{later=false}={}){
      active.done=true;history.replaceState({wz:'done',id},'',location.href);
      const paid=['paid','none'].includes(b.paymentStatus),partial=b.paymentStatus==='partial';
      const title=paid?'Благодарим за оплату':partial?'Осталось доплатить':later?'Бронирование подтверждено':'Ожидаем оплату';
      const text=paid?'Аренда оплачена. Ждём вас в студии.':partial?`Осталось оплатить ${money(b.balanceDueMinor,currency)} — в студии или из кошелька в карточке брони.`:later?`Зал и время закреплены за вами. Статус — «Ожидает оплаты». Оплатить ${money(b.balanceDueMinor,currency)} можно позже: откройте бронь в «Мои бронирования» — онлайн, из кошелька или в студии.`:`К оплате ${money(b.balanceDueMinor,currency)} — в студии, или из кошелька в карточке брони.`;
      main.innerHTML=`<div class="wizard wz-result"><span class="wz-result-mark${paid?' is-paid':''}" aria-hidden="true">${paid?'✓':'₽'}</span><h1 class="wizard-title">${title}</h1><p class="muted">${esc(text)}</p><div class="b-list">${bookingCard(b,zone)}</div><button type="button" class="primary big" id="wz-to-calendar">К бронированиям</button><button type="button" class="secondary big" id="wz-to-home">На главную</button></div>`;
      window.scrollTo({top:0});
      $$('[data-booking]',main).forEach(x=>x.onclick=()=>ctx.openDetail(x.dataset.booking));
      $('#wz-to-calendar').onclick=()=>{ctx.focusDate=dateKey(b.startsAt,zone);ctx.navigate('calendar');};
      $('#wz-to-home').onclick=()=>ctx.navigate('home');
    }

    const steps={room:pickRoom,choose,review,pay};
    active={id,steps,done:false};
    go(w.hold?'review':w.roomCode?'choose':'room');
  }

  return {mount,wizard,refresh:()=>host?.isConnected&&$('#tc-month')?load():null};
}
