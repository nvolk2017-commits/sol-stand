import {api,scoped} from './api.js';
import {$,$$,esc,key,money,dateKey,time,fullDate,zonedISO,toast,errorBox,clearError,plural,hoursText} from './ui.js';
import {back,flow,arrow,hallPhoto,HALLS,byHall,rentalCard,fields,TECH,loading,failed,nothing,payState,dockIcon} from './maket.js';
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
  function month(ym,{selected,marked=new Set(),minDate='',prefix}){
    const [y,m]=ym.split('-').map(Number),len=new Date(Date.UTC(y,m,0)).getUTCDate(),first=(new Date(Date.UTC(y,m-1,1)).getUTCDay()+6)%7,book=prefix==='wz';
    return `<div class="icebox monthSOL">${book?'<strong>Дата</strong>':''}<div class="monthbar"><button type="button" data-${prefix}-month="-1" aria-label="Предыдущий месяц"${minDate&&ym<=minDate.slice(0,7)?' disabled':''}>${arrow(true)}</button><b>${MONTHS[m-1]} ${y} г.</b><button type="button" data-${prefix}-month="1" aria-label="Следующий месяц">${arrow()}</button></div><div class="matrix">${WEEK.map(d=>`<small>${d}</small>`).join('')}${'<i></i>'.repeat(first)}${Array.from({length:len},(_,i)=>{const date=`${ym}-${String(i+1).padStart(2,'0')}`,has=marked.has(date);
      return `<button type="button" data-${prefix}-day="${date}" class="${has?'marked':''}" aria-pressed="${date===selected}" aria-label="${dayTitle(date)}${has?', есть записи':''}"${minDate&&date<minDate?' disabled':''}>${i+1}</button>`;}).join('')}</div></div>`;
  }

  // ---- Calendar screen ----
  // 12.10.2026, §6: «Мои бронирования | Лист ожидания».
  async function mount(container,{tab,focus=null}={}){
    host=container;active=null;
    if(ctx.focusDate){state.selected=ctx.focusDate;state.month=ctx.focusDate.slice(0,7);ctx.focusDate=null;}
    state.tab=tab||'mine';if(state.tab==='mine')state.all=false;
    // ТЗ 15.11.2026: the tabs sit under the month; both show the chosen date.
    // A notification (focus) or «Мои бронирования» opens the whole waitlist.
    // ТЗ 15.11.2026: «Все» — every upcoming record of the tab; the mode (a date
    // or «Все») is kept when switching tabs; choosing a date turns it off.
    if(state.tab==='waitlist'&&(focus||ctx.waitlistAll))state.all=true;ctx.waitlistAll=false;state.focus=focus;
    const halls=byHall(ctx.config.rooms.filter(r=>r.active));
    container.innerHTML=flow(`<h1>Календарь</h1><div id="tc-month"></div><div class="switchSOL icebox" role="group" aria-label="Что показать"><a href="#/calendar" aria-pressed="${state.tab==='mine'}">Мои бронирования</a><a href="#/waitlist" aria-pressed="${state.tab==='waitlist'}">Лист ожидания</a></div><div class="caltools"><b id="tc-title"></b><select id="tc-hall" aria-label="Фильтр залов"><option value="">Все</option>${halls.map(r=>`<option value="${esc(r.code)}"${state.hall===r.code?' selected':''}>${esc(r.name)}</option>`).join('')}</select></div><div id="tc-day"></div><button type="button" class="cta primarySOL" id="tc-book">Забронировать зал</button>`);
    $('#tc-hall').onchange=e=>{state.hall=e.target.value;delete $('#tc-day').dataset.key;draw();};
    $('#tc-book').onclick=()=>wizard({date:state.selected>=today()?state.selected:today(),roomCode:state.hall||undefined});
    await load();
    if(ctx.pendingWizard){const preset=ctx.pendingWizard;ctx.pendingWizard=null;wizard(preset);}
  }
  async function load(){
    const gen=++generation;state.loading=true;draw();
    if(state.tab==='waitlist')api(scoped('/waitlist')).then(r=>{if(gen!==generation)return;state.waitDays=r.entries.filter(e=>['offered','waiting'].includes(e.status)).map(e=>dateKey(e.startsAt,zone));draw();}).catch(()=>{});
    try{
      const from=zonedISO(`${state.month}-01`,'00:00',zone),to=zonedISO(`${addMonths(state.month,1)}-01`,'00:00',zone);
      const r=await api(scoped(`/calendar?${new URLSearchParams({from,to})}`));
      if(gen!==generation)return;state.loading=false;state.bookings=r.bookings.filter(b=>b.trainerId===ctx.session.user.id);draw();
    }catch(e){if(gen===generation&&$('#tc-day')){$('#tc-day').innerHTML=failed(e);$('#mk-retry').onclick=load;}}
  }
  function draw(){
    if(!host?.isConnected||!$('#tc-month'))return;
    const marked=new Set(state.tab==='waitlist'?state.waitDays||[]:state.bookings.filter(b=>b.status!=='cancelled'&&(!state.hall||b.roomCode===state.hall)).map(b=>dateKey(b.startsAt,zone)));
    $('#tc-title').textContent=state.tab==='waitlist'&&state.all?'Все заявки':dayTitle(state.selected);ctx.calendarDate=state.selected;
    $('#tc-month').innerHTML=month(state.month,{selected:state.all?null:state.selected,marked,prefix:'cal'});
    if(state.tab==='waitlist'){
      if($('#tc-waitlist')&&$('#tc-day').dataset.key===`${state.selected}|${state.all}|${state.hall||''}`){wireMonth();return;}
      $('#tc-day').dataset.key=`${state.selected}|${state.all}|${state.hall||''}`;
      $('#tc-day').innerHTML='<div id="tc-waitlist"></div>';
      ctx.waitlist.trainerList($('#tc-waitlist'),{focus:state.focus,room:state.hall||null,date:state.all?null:state.selected,upcoming:Boolean(state.all)&&!state.focus,onAll:()=>{state.all=true;draw();}});state.focus=null;
      wireMonth();return;
    }
    delete $('#tc-day').dataset.key;
    const list=state.bookings.filter(b=>dateKey(b.startsAt,zone)===state.selected&&(!state.hall||b.roomCode===state.hall)).sort((a,b)=>(a.status==='cancelled')-(b.status==='cancelled')||a.startsAt.localeCompare(b.startsAt));
    $('#tc-day').innerHTML=state.loading?loading():list.length?list.map(b=>`<button type="button" class="icebox hallSOL" data-booking="${esc(b.id)}">${hallPhoto(b.roomCode)}<span><b>${esc(b.roomName||b.roomCode)}</b><small>${time(b.startsAt,zone)}–${time(b.endsAt,zone)}</small><small>${payState(b)[0]}</small></span>${arrow()}</button>`).join(''):nothing('Нет бронирований','На выбранную дату у тебя пока нет тренировок.');
    wireMonth();
    $$('[data-booking]',$('#tc-day')).forEach(b=>b.onclick=()=>ctx.openDetail(b.dataset.booking));
  }

  function wireMonth(){
    $$('[data-cal-day]').forEach(b=>b.onclick=()=>{state.selected=b.dataset.calDay;state.all=false;draw();});
    $$('[data-cal-month]').forEach(b=>b.onclick=()=>{state.month=addMonths(state.month,Number(b.dataset.calMonth));const first=`${state.month}-01`;state.selected=state.month===today().slice(0,7)?today():first;load();});
  }
  // ---- Booking: a sequence of screens in the main area ----
  function wizard(preset={}){
    const main=$('#main');if(!main)return;
    const base=preset.waitlistEntryId?'#/waitlist':'#/calendar';
    if(location.hash!==base)history.replaceState(null,'',`${location.pathname}${base}`);
    ctx.setNav?.('calendar');
    const rooms=byHall(ctx.config.rooms.filter(r=>r.active));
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
    const screen=(title,body)=>{main.innerHTML=flow(`${back(esc(title)).replace(/ data-back="[^"]*"/,' data-wz-back')}${body}`);window.scrollTo({top:0});$('[data-wz-back]').onclick=()=>history.back();};

    function pickRoom(){
      screen('Выберите зал',rooms.map(r=>`<button type="button" class="hallSOL icebox" data-room="${esc(r.code)}">${hallPhoto(r.code)}<span><b>${esc(r.name)}</b><small>${esc(capacity(r.code))}</small></span>${arrow()}</button>`).join(''));
      $$('[data-room]').forEach(b=>b.onclick=()=>{if(w.roomCode!==b.dataset.room){w.roomCode=b.dataset.room;w.startsAt='';w.durationMinutes=0;}go('choose');});
    }

    function choose(){
      const list=services(),{min,max}=range(w.roomCode);
      w.clientCount=Math.max(min,Math.min(max,w.clientCount));
      const fits=list.filter(s=>w.clientCount>=(s.minPartySize||1)&&w.clientCount<=(s.maxPartySize||max)).map(s=>s.durationMinutes).sort((a,b)=>a-b);
      if(!fits.includes(w.durationMinutes))w.durationMinutes=fits.includes(60)?60:fits.includes(55)?55:fits[0]||0;
      const room=rooms.find(r=>r.code===w.roomCode);
      screen(room?.name||'Бронирование',`<div id="wz-month"></div>
        <div class="icebox groupSOL"><strong>Количество клиентов</strong><div class="chipsSOL">${Array.from({length:max-min+1},(_,i)=>min+i).map(n=>`<button type="button" data-clients="${n}" aria-pressed="${n===w.clientCount}">${clientsText(n)}</button>`).join('')}</div></div>
        <div class="icebox groupSOL"><strong>Продолжительность</strong><div class="chipsSOL">${fits.map(d=>`<button type="button" data-duration="${d}" aria-pressed="${d===w.durationMinutes}">${esc(hoursText(d))}</button>`).join('')||'<p>Для этого числа клиентов нет подходящей длительности.</p>'}</div>${ctx.config.bufferMinutes?`<p>После аренды ${ctx.config.bufferMinutes} минут на подготовку зала.</p>`:TECH}</div>
        <div class="icebox groupSOL"><strong>Время</strong><div id="wz-slots">${loading('Ищем свободное время…')}</div></div>
        <div class="icebox groupSOL"><label for="wz-notes"><strong>Комментарий для студии</strong><small>необязательно</small></label><textarea id="wz-notes" name="notes" rows="3" maxlength="1000" placeholder="Например, нужен дополнительный инвентарь">${esc(w.notes)}</textarea></div>
        <div id="wz-error" class="error" hidden></div><button type="button" class="cta primarySOL" id="wz-next" disabled>Продолжить</button>`);
      const drawMonth=()=>{$('#wz-month').innerHTML=month(w.month,{selected:w.date,minDate:today(),prefix:'wz'});
        $$('[data-wz-day]').forEach(b=>b.onclick=()=>{w.date=b.dataset.wzDay;w.startsAt='';drawMonth();slots();});
        $$('[data-wz-month]').forEach(b=>b.onclick=()=>{w.month=addMonths(w.month,Number(b.dataset.wzMonth));drawMonth();});};
      drawMonth();
      $$('[data-clients]').forEach(b=>b.onclick=()=>{w.clientCount=Number(b.dataset.clients);w.startsAt='';w.notes=$('[name="notes"]').value;const y=scrollY;choose();window.scrollTo(0,y);});
      $$('[data-duration]').forEach(b=>b.onclick=()=>{w.durationMinutes=Number(b.dataset.duration);w.startsAt='';$$('[data-duration]').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));slots();});
      $('[name="notes"]').oninput=e=>{w.notes=e.target.value;};
      $('#wz-next').onclick=()=>{w.notes=$('[name="notes"]').value.trim();go('review');};
      slots();
    }
    let slotGen=0;
    async function slots(){
      const gen=++slotGen,box=$('#wz-slots'),next=$('#wz-next');if(!box)return;next.disabled=!w.startsAt;
      if(!w.durationMinutes){box.innerHTML='<p>Выберите длительность.</p>';return;}
      box.innerHTML=loading('Ищем свободное время…');
      try{const r=await api(scoped(`/availability?${new URLSearchParams({date:w.date,roomCode:w.roomCode,durationMinutes:w.durationMinutes,clientCount:w.clientCount})}`));
        if(gen!==slotGen||!box.isConnected)return;
        if(w.startsAt&&!r.slots.some(s=>Date.parse(s.startsAt)===Date.parse(w.startsAt)))w.startsAt='';
        // §6: busy time is grey but can be tapped — to join the waitlist.
        const all=[...r.slots,...(r.busy||[])].sort((a,b)=>a.startsAt.localeCompare(b.startsAt));
        box.innerHTML=all.length?`<div class="chipsSOL timesSOL">${all.map(s=>s.busy?`<button type="button" class="busy${s.waitlisted?' is-waitlisted':''}" data-busy="${esc(s.startsAt)}" aria-label="${esc(time(s.startsAt,zone))} — занято${s.waitlisted?', вы в листе ожидания':', можно встать в лист ожидания'}">${esc(time(s.startsAt,zone))}${s.waitlisted?' ✓':''}</button>`
          :`<button type="button" data-start="${esc(s.startsAt)}" aria-pressed="${Date.parse(s.startsAt)===Date.parse(w.startsAt)}">${esc(time(s.startsAt,zone))}</button>`).join('')}</div>${r.busy?.length?'<p>Серым — занято. Нажмите, чтобы встать в лист ожидания.</p>':''}`:'<p>На эту дату нет свободного времени. Выберите другой день или длительность.</p>';
        $$('[data-start]',box).forEach(b=>b.onclick=()=>{w.startsAt=b.dataset.start;$$('[data-start]',box).forEach(x=>x.setAttribute('aria-pressed',String(x===b)));$('#wz-next').disabled=false;});
        $$('[data-busy]',box).forEach(b=>b.onclick=()=>{if(b.classList.contains('is-waitlisted')){toast('Вы уже в листе ожидания на это время. Статус — в календаре, вкладка «Лист ожидания».');return;}
          ctx.waitlist.offerJoin({roomCode:w.roomCode,startsAt:b.dataset.busy,durationMinutes:w.durationMinutes,clientCount:w.clientCount},{onJoined:slots});});
        if(!all.length&&r.dayStatus&&r.dayStatus!=='open')box.innerHTML=`<p>${r.dayStatus==='closed'?'В этот день студия закрыта.':'Этот день еще не открыт для бронирования.'}</p>`;
        if(!all.length&&r.generalOpensAt)box.innerHTML=`<p>Общая запись на этот месяц откроется ${esc(fullDate(r.generalOpensAt,zone))}, ${time(r.generalOpensAt,zone)}. <a class="text-link" href="#/presale">Предзапись</a></p>`;
        // Общая запись откроется сама, пока мастер на экране.
        if(r.generalOpensAt){const left=Date.parse(r.generalOpensAt)-Date.now();if(left<864e5)setTimeout(()=>{if(gen===slotGen&&box.isConnected)slots();},Math.max(5000,left+800));}
        next.disabled=!w.startsAt;
      }catch(e){if(gen===slotGen&&box.isConnected){box.innerHTML='';errorBox($('#wz-error'),e);}}
    }
    const selection=()=>({roomCode:w.roomCode,startsAt:w.startsAt,durationMinutes:w.durationMinutes,clientCount:w.clientCount,...(w.promo?{promoCode:w.promo}:{}),...(w.hold?{waitlistEntryId:w.hold}:{})});
    const endsAt=()=>new Date(Date.parse(w.startsAt)+w.durationMinutes*60000).toISOString();

    async function review(){
      screen('Проверьте данные',loading('Рассчитываем стоимость…'));
      try{const r=await api(scoped('/booking-preview'),{method:'POST',body:selection()});w.quote=r.quote;w.options=w.promo&&r.quote.discountMinor?[]:r.subscription?.options||[];}
      catch(e){if(w.promo){w.promo='';toast(`Промокод снят: ${e.message}`);return review();}screen('Проверьте данные',`<div class="icebox mk-fail" role="alert"><p>${esc(e.message)}</p></div><button type="button" class="sbutton mk-wide" id="wz-retry">${w.hold?'К листу ожидания':'Выбрать другое время'}</button>`);$('#wz-retry').onclick=()=>w.hold?ctx.navigate('waitlist'):history.back();return;}
      const room=rooms.find(r=>r.code===w.roomCode),q=w.quote;
      const sub=w.options[0],draft={roomCode:w.roomCode,roomName:room?.name,startsAt:w.startsAt,endsAt:endsAt()};
      screen('Проверьте данные',`${w.hold?'<p class="mk-note">Это время закреплено за вами из листа ожидания.</p>':''}${rentalCard(draft,zone,{flags:false})}
        ${fields([['Клиенты',clientsText(w.clientCount)],['Длительность',esc(hoursText(w.durationMinutes))],q.discountMinor?['Скидка',`−${money(q.discountMinor)}`]:null,['Стоимость',money(q.chargeMinor??q.amountMinor)]])}
        ${w.notes?`<p class="icebox pnote mk-pre">${esc(w.notes)}</p>`:''}${TECH}
        ${sub?`<div class="icebox pnote"><b>По абонементу «${esc(sub.parts?.length>1?sub.parts.map(p=>p.name).join('» и «'):sub.name)}»</b><br>${ctx.config.bufferMinutes?`Занятие ${esc(hoursText(w.durationMinutes))} + ${ctx.config.bufferMinutes} технических минут, спишется ${esc(hoursText(sub.minutes))}.`:`Спишется ${esc(hoursText(sub.minutes))}${sub.parts?.length>1?` (${sub.parts.map(p=>`${esc(hoursText(p.minutes))} с «${esc(p.name)}»`).join(' и ')})`:''}.`} Останется ${sub.parts?.length>1?sub.parts.map(p=>`на «${esc(p.name)}» — ${esc(hoursText(p.remainingMinutes-p.minutes))}`).join(', '):esc(hoursText(sub.remainingMinutes-sub.minutes))}.</div>`:''}
        <div class="icebox groupSOL wz-promo"><strong>Промокод или купон</strong><small>необязательно</small>${w.promo?`<div class="solPair mk-inline"><b>${esc(w.promo)}</b><button type="button" class="sbutton" id="wz-promo-off">Убрать</button></div>`:'<div id="wz-coupons"></div><div class="mk-inline"><input id="wz-promo-code" maxlength="32" autocapitalize="characters" autocomplete="off" aria-label="Промокод" placeholder="Введите промокод"><button type="button" class="sbutton" id="wz-promo-go">Применить</button></div><div id="wz-promo-error" class="error" hidden></div>'}</div>
        <button type="button" class="cta primarySOL" id="wz-pay">Перейти к оплате</button>`);
      // ТЗ 22.12.2026: a privilege coupon or a promo code; the server recounts the price at once.
      const usePromo=async code=>{const box=$('#wz-promo-error');clearError(box);w.promo=code.trim().toUpperCase();if(!w.promo)return;
        try{const r=await api(scoped('/booking-preview'),{method:'POST',body:selection()});if(!r.quote.discountMinor)throw new Error('Этот промокод не дает скидку на выбранную аренду.');review();}catch(e){w.promo='';errorBox(box,e);}};
      $('#wz-promo-off')?.addEventListener('click',()=>{w.promo='';review();});
      $('#wz-promo-go')?.addEventListener('click',()=>usePromo($('#wz-promo-code').value));
      const cp=$('#wz-coupons');if(cp)api(scoped('/loyalty/coupons')).then(r=>{if(!cp.isConnected)return;const mine=r.coupons.filter(c=>c.status==='available');cp.innerHTML=mine.length?`<div class="chipsSOL">${mine.map(c=>`<button type="button" data-coupon="${esc(c.code)}">${esc(c.name)} −${String(c.percent).replace('.',',')}%</button>`).join('')}</div>${w.options.length?'<p>Купон не сочетается с абонементом.</p>':''}`:'';$$('[data-coupon]',cp).forEach(b=>b.onclick=()=>usePromo(b.dataset.coupon));}).catch(()=>{});
      $('#wz-pay').onclick=()=>go('pay');
    }

    async function pay(){
      if(!w.quote)return review();
      screen('Оплата аренды',loading('Загружаем способы оплаты…'));
      let wallet={depositMinor:0,cashbackMinor:0};try{wallet=(await api(scoped('/wallets/me'))).wallet;}catch{}
      const q=w.quote,price=q.chargeMinor??q.amountMinor,room=rooms.find(r=>r.code===w.roomCode);
      // 12.10.2026, §7: details, method, total — three cards and «Оплатить N руб.».
      const draft={roomCode:w.roomCode,roomName:room?.name,startsAt:w.startsAt,endsAt:endsAt()};
      screen('Оплата аренды',`${rentalCard(draft,zone,{flags:false})}<p class="mk-note">${clientsText(w.clientCount)} · ${esc(hoursText(w.durationMinutes))}${q.discountMinor?` · ${money(q.amountMinor)}, скидка ${money(q.discountMinor)}`:''}</p>
        <div class="plans"><div class="payhead"><h2>Способ оплаты</h2></div><p class="payhint">Накопленные средства спишутся первыми, остаток оплатите одним способом.</p><div id="wz-methods"></div><div id="wz-total" class="icebox tally" aria-live="polite"></div></div>
        <div class="icebox groupSOL"><label for="wz-client-mode"><strong>Клиент</strong><small>необязательно</small></label><select id="wz-client-mode"><option value="none">Не указывать</option><option value="registered">Зарегистрированный клиент</option><option value="name">Вписать имя</option></select><div id="wz-client-box"></div></div><div id="wz-pay-error" class="error" hidden></div>
        <button type="button" class="cta primarySOL" id="wz-confirm" disabled>Подтвердить бронирование</button><button type="button" class="sbutton mk-wide" id="wz-later">Оплатить позже</button><p class="mk-note">Зал и время закрепятся за вами сразу. Оплатить можно потом в разделе «Мои бронирования».</p>`);
      let sending=false;
      const label=p=>payButtonText(p,currency,'Подтвердить бронирование');
      const pm=payMethods($('#wz-methods'),{price,wallet,online:ctx.online?.available(),onlineMethods:ctx.online?.methods()||[],savedCards:ctx.online?.cards?.()||[],subscriptions:w.options,currency,summary:$('#wz-total'),onChange:p=>{const b=$('#wz-confirm');if(b&&!sending){b.disabled=!p.ready;b.textContent=label(p);}}});
      // ТЗ 03.11.2026 §3: the client is optional and never limits the booking.
      let wzClient=null;
      $('#wz-client-mode').onchange=e=>{const box=$('#wz-client-box');wzClient=null;box.innerHTML=e.target.value==='registered'?'<input type="search" id="wz-client-q" placeholder="Имя или телефон" aria-label="Поиск клиента"><div id="wz-client-found"></div>':e.target.value==='name'?'<input id="wz-client-name" maxlength="100" placeholder="Имя клиента" aria-label="Имя клиента">':'';
        $('#wz-client-name')?.addEventListener('input',x=>{const v=x.target.value.trim();wzClient=v.length>=2?{name:v}:null;});
        $('#wz-client-q')?.addEventListener('input',async x=>{const q=x.target.value.trim();if(q.length<2)return;try{const r=await api(scoped(`/registered-clients?${new URLSearchParams({q})}`)),found=$('#wz-client-found');found.innerHTML=r.clients.map(c=>`<button type="button" class="sbutton mk-wide" data-c="${esc(c.id)}">${esc(c.name)}${c.phone4?` · ${esc(c.phone4)}`:''}</button>`).join('')||'<p class="small muted">Никого не нашли.</p>';$$('[data-c]',found).forEach(b=>b.onclick=()=>{wzClient={id:b.dataset.c};found.innerHTML=`<p class="small">Выбран: ${esc(b.textContent)}</p>`;});}catch{}});};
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
      const text=paid?'Аренда оплачена. Ждем вас в студии.':partial?`Осталось оплатить ${money(b.balanceDueMinor,currency)} — в студии или из кошелька в карточке брони.`:later?`Зал и время закреплены за вами. Статус — «Ожидает оплаты». Оплатить ${money(b.balanceDueMinor,currency)} можно позже: откройте бронь в «Мои бронирования» — онлайн, из кошелька или в студии.`:`К оплате ${money(b.balanceDueMinor,currency)} — в студии, или из кошелька в карточке брони.`;
      main.innerHTML=flow(`<h1>${title}</h1>${rentalCard(b,zone)}<p class="mk-note">${esc(text)}</p><button type="button" class="cta primarySOL" data-booking="${esc(b.id)}">Открыть бронирование</button><button type="button" class="sbutton mk-wide" id="wz-to-calendar">К календарю</button><button type="button" class="sbutton mk-wide" id="wz-to-home">На главную</button>`);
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
