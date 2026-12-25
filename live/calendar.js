import {api,scoped} from './api.js';
import {$,$$,esc,dateKey,addDays,time,zonedISO,money,toast,errorBox,clearError,modal,closeModal} from './ui.js';

const CALENDAR_PREFS='sol-live-calendar-view';
export const clearCalendarState=()=>{try{sessionStorage.removeItem(CALENDAR_PREFS);}catch{}};
// Booking colour by state: cancelled red, finished grey, paid green, unpaid orange.
// A no-show is finished; a subscription rental without a surcharge counts as paid.
// Payment is a separate fact: a finished rental still owing money gets an orange dot.
export function bookingTone(b){
  if(b.status==='cancelled')return 'tone-cancelled';
  if(b.status==='completed'||b.status==='no_show')return 'tone-completed';
  return ['awaiting','partial'].includes(b.paymentStatus)?'tone-unpaid':'tone-paid';
}
export const owes=b=>b.status!=='cancelled'&&(b.balanceDueMinor||0)>0;
export const holderLabel=b=>`${b.trainerName||(b.holder==='none'?'Тренер не указан':'Без аккаунта')}${b.trainerPhone4?` · ${b.trainerPhone4}`:''}`;

// 20.10.2026: the staff calendar as a visual journal (like YCLIENTS): one day,
// a vertical time scale, a column per room, coloured blocks. A block opens
// the booking (details, payment, actions); empty time opens a new booking
// with the room, date and time filled in. Trainers have their own calendar.
export function createCalendar(ctx) {
  const zone=ctx.config.studio.timezone,currency=ctx.config.currencyCode;
  let saved={};try{saved=JSON.parse(sessionStorage.getItem(CALENDAR_PREFS)||'{}');}catch{}
  const validDate=typeof saved?.date==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(saved.date);
  const state={date:validDate?saved.date:dateKey(new Date(),zone),showCancelled:Boolean(saved?.showCancelled),showWaitlist:saved?.showWaitlist!==false,data:null,signature:'',generation:0,loading:false,
    // kept for callers that reveal a booking
    room:'',trainer:'',status:'active',view:'day'};
  let host=null,mountGeneration=0,shownDate='';
  const today=()=>dateKey(new Date(),zone);
  const persist=()=>{try{sessionStorage.setItem(CALENDAR_PREFS,JSON.stringify({date:state.date,showCancelled:state.showCancelled,showWaitlist:state.showWaitlist}));}catch{}};
  const rooms=()=>ctx.config.rooms.filter(r=>r.active);
  const mounted=gen=>gen===mountGeneration&&host?.isConnected&&ctx.view==='calendar';
  // ТЗ 16.11.2026: a more compact grid on a computer (more hours fit); the phone keeps 60.
  const HOUR=()=>window.matchMedia('(max-width:640px)').matches?60:58;
  const chip=date=>{const d=new Date(`${date}T12:00:00Z`);return {wd:new Intl.DateTimeFormat('ru-RU',{weekday:'short',timeZone:'UTC'}).format(d).replace('.',''),day:d.getUTCDate()};};

  function mount(container){
    host=container;const gen=++mountGeneration;
    if(ctx.focusDate){state.date=ctx.focusDate;ctx.focusDate=null;}
    container.innerHTML=`<section class="journal">
      <div id="calendar-error" class="error" hidden></div>
      <aside class="j-side" id="j-side"><div class="j-mini" id="j-mini" aria-label="Выбор даты"></div></aside>
      <p class="j-date" id="j-date" aria-live="polite"></p>
      <div class="journal-board" id="j-board" aria-busy="true"><p role="status" class="muted j-loading">Загружаем журнал…</p></div>
      <div class="journal-legend"><span><i class="lg tone-paid"></i>Оплачено</span><span><i class="lg tone-unpaid"></i>Не оплачено</span><span><i class="lg tone-completed"></i>Завершено</span><span><i class="lg tone-completed"><b class="debt-dot"></b></i>Долг</span><span><i class="lg is-reminded"></i>Напоминание отправлено</span><label class="lg-toggle"><input type="checkbox" id="j-cancelled"${state.showCancelled?' checked':''}><i class="lg tone-cancelled"></i>Отмененные</label><label class="lg-toggle"><input type="checkbox" id="j-waitlist"${state.showWaitlist?' checked':''}><i class="lg tone-waitlist"></i>Лист ожидания</label><span><i class="lg block"></i>Закрыто</span></div>
      <div class="journal-week" id="j-week" role="tablist" aria-label="Дни недели"></div>
    </section>`;
    $('#j-cancelled').onchange=e=>{state.showCancelled=e.target.checked;persist();render(true);};
    $('#j-waitlist').onchange=e=>{state.showWaitlist=e.target.checked;persist();render(true);};
    showDate();week();mini();placeLegend();load(false,gen);
  }
  // On a computer the legend stands in the left column under the month.
  const wideMQ=window.matchMedia('(min-width:1024px)');
  function placeLegend(){const lg=host?.querySelector('.journal-legend'),side=host?.querySelector('#j-side'),wk=host?.querySelector('#j-week');if(!lg||!side||!wk)return;if(wideMQ.matches){if(lg.parentElement!==side)side.append(lg);}else if(lg.nextElementSibling!==wk)wk.before(lg);}
  wideMQ.addEventListener?.('change',()=>{placeLegend();fitBoard();});
  // ТЗ 17.11.2026 (computer): a month on the left picks the day; the legend sits under it.
  const MONTHS=['Январь','Февраль','Март','Апрель','Май','Июнь','Июль','Август','Сентябрь','Октябрь','Ноябрь','Декабрь'];
  function mini(){
    const box=$('#j-mini');if(!box)return;
    const ym=state.miniMonth||state.date.slice(0,7),[y,m]=ym.split('-').map(Number),lead=(new Date(Date.UTC(y,m-1,1)).getUTCDay()+6)%7,days=new Date(Date.UTC(y,m,0)).getUTCDate(),now=today();
    const cells=Array.from({length:lead},()=>'<span></span>').concat(Array.from({length:days},(_,i)=>{const d=`${ym}-${String(i+1).padStart(2,'0')}`;
      return `<button type="button" class="jm-day${d===state.date?' is-on':''}${d===now?' is-today':d<now?' is-past':closedDay(d)?' is-closed':isWeekend(d)?' is-weekend':''}" data-mini="${d}" aria-pressed="${d===state.date}">${i+1}</button>`;}));
    box.innerHTML=`<div class="jm-head"><button type="button" class="jm-nav" data-mm="-1" aria-label="Предыдущий месяц">‹</button><strong>${MONTHS[m-1]} ${y}</strong><button type="button" class="jm-nav" data-mm="1" aria-label="Следующий месяц">›</button></div><div class="jm-week">${['ПН','ВТ','СР','ЧТ','ПТ','СБ','ВС'].map(w=>`<span>${w}</span>`).join('')}</div><div class="jm-grid">${cells.join('')}</div>`;
    $$('[data-mm]',box).forEach(b=>b.onclick=()=>{const d=new Date(Date.UTC(y,m-1+Number(b.dataset.mm),1));state.miniMonth=`${d.getUTCFullYear()}-${String(d.getUTCMonth()+1).padStart(2,'0')}`;mini();});
    $$('[data-mini]',box).forEach(b=>b.onclick=()=>go(b.dataset.mini));
  }
  // ТЗ 16.11.2026: the chosen day above the calendar, «15 ноября».
  const showDate=()=>{const el=$('#j-date');if(el)el.textContent=new Intl.DateTimeFormat('ru-RU',{day:'numeric',month:'long',timeZone:'UTC'}).format(new Date(`${state.date}T12:00:00Z`));};
  function go(date){state.date=date;state.miniMonth=date.slice(0,7);showDate();week();mini();state.data=null;load(false,mountGeneration);}
  function week(){
    const box=$('#j-week');if(!box)return;
    // 21.10.2026: a strip of days around the chosen one, scrolled by a swipe;
    // the first day of a month carries the month's name.
    const start=addDays(state.date,-45),days=Array.from({length:106},(_,i)=>addDays(start,i));
    // Дополнение №3: one colour per day — closed by the studio (red) wins over
    // today (green), which wins over a weekend (orange).
    const now=today(),tone=d=>closedDay(d)?' is-closed':d===now?' is-today':isWeekend(d)?' is-weekend':'';
    box.innerHTML=days.map(d=>{const c=chip(d),first=d.endsWith('-01');return `<button type="button" role="tab" class="wd${d===state.date?' is-on':''}${tone(d)}${first?' is-month':''}" data-day="${d}" aria-selected="${d===state.date}"${closedDay(d)?' title="Студия закрыта"':''}>${first?`<em>${esc(new Intl.DateTimeFormat('ru-RU',{month:'short',timeZone:'UTC'}).format(new Date(`${d}T12:00:00Z`)).replace('.',''))}</em>`:''}<small>${esc(c.wd)}</small><strong>${c.day}</strong></button>`;}).join('');
    $$('[data-day]',box).forEach(b=>b.onclick=()=>go(b.dataset.day));
    const on=box.querySelector('.is-on');if(on)requestAnimationFrame(()=>{box.style.scrollBehavior='auto';box.scrollLeft=on.offsetLeft-box.clientWidth/2+on.offsetWidth/2;box.style.scrollBehavior='';});
  }
  async function load(background=false,gen=mountGeneration){
    if(!mounted(gen)||(background&&state.loading))return;
    persist();const id=++state.generation;state.loading=true;
    try{
      const from=zonedISO(state.date,'00:00',zone),to=zonedISO(addDays(state.date,1),'00:00',zone);
      const [data,dayInfo]=await Promise.all([api(scoped(`/calendar?${new URLSearchParams({from,to})}`)),api(scoped(`/schedule-days?${new URLSearchParams({from:addDays(state.date,-7),to:addDays(state.date,7)})}`))]);
      if(id!==state.generation||!mounted(gen))return;
      state.calendarOn=dayInfo.enabled;state.days=new Map(dayInfo.days.map(d=>[d.date,d]));state.data=data;mini();clearError($('#calendar-error'));render(!background);
    }catch(error){
      if(id!==state.generation||!mounted(gen))return;
      errorBox($('#calendar-error'),error);
      if(!state.data)$('#j-board').innerHTML='<div class="empty-state small-empty"><h3>Журнал пока недоступен</h3><p class="muted">Проверьте подключение и повторите.</p><button class="secondary" id="calendar-retry">Повторить</button></div>';
      $('#calendar-retry')?.addEventListener('click',()=>load());
    }finally{if(id===state.generation)state.loading=false;$('#j-board')?.setAttribute('aria-busy','false');}
  }
  const weekday=date=>new Date(`${date}T12:00:00Z`).getUTCDay()||7;
  const dayRule=date=>{if(state.calendarOn){const d=state.days?.get(date);return d?.status==='open'?{opensAt:d.opensAt,closesAt:d.closesAt}:{closed:true};}const s=ctx.config.schedule;return (s?.exceptions||[]).find(r=>r.localDate===date)||(s?.weeklyHours||[]).find(r=>r.isoWeekday===weekday(date));};
  const isWeekend=date=>weekday(date)>=6;
  // Closed only by the studio's own settings, not by the state calendar.
  const closedDay=date=>{if(!ctx.config.schedule)return false;const rule=dayRule(date);return !rule||Boolean(rule.closed);};
  // The studio's opening hours of the day (plus anything outside them).
  function windowOf(date){
    const rule=dayRule(date);
    if(!rule||rule.closed)return null;
    return {start:Date.parse(zonedISO(date,rule.opensAt,zone)),end:Date.parse(zonedISO(rule.closesNextDay?addDays(date,1):date,rule.closesAt,zone))};
  }
  function range(entries){
    const from=Date.parse(zonedISO(state.date,'00:00',zone)),w=windowOf(state.date);
    let first=w?Math.floor((w.start-from)/36e5):9,last=w?Math.ceil((w.end-from)/36e5):22;
    for(const e of entries){first=Math.min(first,Math.max(0,Math.floor((Date.parse(e.startsAt)-from)/36e5)));last=Math.max(last,Math.min(24,Math.ceil((Date.parse(e.endsAt)-from)/36e5)));}
    return {from,first,last,open:w};
  }
  function fitBoard(){const s=$('#j-board .jb-scroll'),nav=document.querySelector('.app-header nav'),legend=document.querySelector('.journal-legend'),strip=$('#j-week');if(!s||!nav||!strip)return;
    const wide=window.matchMedia('(min-width:1024px)').matches,edge=nav.getBoundingClientRect(),bottom=edge.top>200?edge.top:innerHeight,below=wide?24:legend.offsetHeight+strip.offsetHeight+24;
    s.style.maxHeight=`${Math.max(280,Math.floor(bottom-s.getBoundingClientRect().top-below))}px`;}
  addEventListener('resize',()=>fitBoard());
  function render(force=false){
    const board=$('#j-board');if(!board||!state.data)return;
    // ТЗ 15.11.2026: cancellations (red) and the waitlist (blue) are thin strips
    // at the right edge of the room; rentals keep their cards beside them.
    const all=state.data.bookings||[],list=all.filter(b=>b.status!=='cancelled'),blocks=state.data.blocks||[];
    const cancelled=state.showCancelled?all.filter(b=>b.status==='cancelled'):[],waiting=state.showWaitlist?(state.data.waitlist||[]):[];
    const sig=JSON.stringify([list,cancelled,waiting,blocks,state.date,Math.floor(Date.now()/60000)]);if(!force&&sig===state.signature)return;state.signature=sig;
    const prevTop=board.querySelector('.jb-scroll')?.scrollTop,prevLeft=board.querySelector('.jb-scroll')?.scrollLeft;
    const r=range([...list,...cancelled,...waiting,...blocks]),H=HOUR(),height=(r.last-r.first)*H,origin=r.from+r.first*36e5,cols=rooms();
    const y=iso=>(Date.parse(iso)-origin)/36e5*H;
    const hours=Array.from({length:r.last-r.first},(_,i)=>`<span class="jb-hour" style="top:${i*H}px">${String(r.first+i).padStart(2,'0')}:00</span>`).join('');
    const lines=Array.from({length:(r.last-r.first)*2},(_,i)=>`<i class="jb-line${i%2?' half':''}" style="top:${i*H/2}px"></i>`).join('');
    const closed=r.open?[[origin,r.open.start],[r.open.end,r.from+r.last*36e5]].filter(([a,b])=>b>a).map(([a,b])=>`<i class="jb-off" style="top:${(a-origin)/36e5*H}px;height:${(b-a)/36e5*H}px"></i>`).join(''):`<i class="jb-off jb-off-day" style="top:0;height:${height}px"><b>Студия не работает</b></i>`;
    // Overlapping entries of one room form one strip.
    const groups=items=>{const out=[];for(const e of [...items].sort((a,b)=>a.startsAt.localeCompare(b.startsAt))){const g=out.at(-1);if(g&&Date.parse(e.startsAt)<Date.parse(g.endsAt)){g.items.push(e);if(e.endsAt>g.endsAt)g.endsAt=e.endsAt;}else out.push({startsAt:e.startsAt,endsAt:e.endsAt,items:[e]});}return out;};
    const stripsOf=code=>({red:groups(cancelled.filter(b=>b.roomCode===code)),blue:groups(waiting.filter(e=>e.roomCode===code))});
    const LANE=13,meets=(g,b)=>Date.parse(g.startsAt)<Date.parse(b.endsAt)&&Date.parse(b.startsAt)<Date.parse(g.endsAt);
    const stripHtml=(g,kind,i,code,right)=>{const top=y(g.startsAt),h=Math.max(18,y(g.endsAt)-top-2),n=g.items.length;
      return `<button type="button" class="jb-strip is-${kind}" style="top:${top+1}px;height:${h}px;right:${right}px" data-strip="${kind}:${esc(code)}:${i}" aria-label="${kind==='cancelled'?`Отменено: ${n}`:`Лист ожидания: ${n}`}, ${time(g.startsAt,zone)}–${time(g.endsAt,zone)}">${n>1?`<b>${n}</b>`:''}</button>`;};
    const card=(b,strips={red:[],blue:[]})=>{const top=y(b.startsAt),h=Math.max(26,y(b.endsAt)-top-2),tone=bookingTone(b);
      const inset=3+(strips.red.some(g=>meets(g,b))||strips.blue.some(g=>meets(g,b))?(strips.red.length?LANE:0)+(strips.blue.length?LANE:0):0);
      return `<button type="button" class="jb-ev ${tone}${h<44?' is-small':''}${b.reminded?' is-reminded':''}" style="top:${top+1}px;height:${h}px;right:${inset}px" data-booking="${esc(b.id)}" aria-label="${esc(`${time(b.startsAt,zone)}–${time(b.endsAt,zone)}, ${holderLabel(b)}, клиентов ${b.clientCount}`)}">${owes(b)&&tone==='tone-completed'?'<b class="debt-dot" title="Есть задолженность"></b>':''}<span class="jb-time">${time(b.startsAt,zone)}–${time(b.endsAt,zone)}</span><span class="jb-who">${esc(b.holder==='none'?'Тренер не указан':String(b.trainerName||'Без аккаунта').trim().split(/\s+/)[0])}</span>${b.isNew?'<b class="new-badge jb-new" title="Первая аренда в SÕL">NEW</b>':''}${b.resident?'<b class="rs-mark-ev" title="Аренда по резидентству">Резидент</b>':''}${b.giftDiscount?`<b class="gift-badge" title="${esc(`Скидка ${b.giftDiscount.percent}% · ${b.giftDiscount.reason}`)}"><span class="gb-word">Скидка </span><span class="gb-minus">−</span>${b.giftDiscount.percent}%</b>`:''}<span class="jb-phone">${[b.trainerPhone4,`${b.clientCount} кл.`].filter(Boolean).map(esc).join(' · ')}</span>${b.reminded?'<span class="sr-only">Напоминание тренеру отправлено</span>':''}</button>`;};
    const blockCard=b=>{const top=Math.max(0,y(b.startsAt)),h=Math.max(20,Math.min(height,y(b.endsAt))-top-2);if(b.dayClosure)return `<div class="jb-ev block is-closure" data-closure style="top:${top+1}px;height:${h}px"><span class="jb-who">Закрыто</span></div>`;return `<button type="button" class="jb-ev block" style="top:${top+1}px;height:${h}px" data-block="${esc(b.id)}"><span class="jb-time">${time(b.startsAt,zone)}–${time(b.endsAt,zone)}</span><span class="jb-who">Закрыто${b.reason?` · ${esc(b.reason)}`:''}</span></button>`;};
    const now=Date.now(),nowLine=state.date===today()&&now>origin&&now<r.from+r.last*36e5?`<i class="jb-now" style="top:${(now-origin)/36e5*H}px"></i>`:'';
    board.innerHTML=`<div class="jb-scroll" tabindex="0"><div class="jb-grid" style="--cols:${cols.length};--h:${height}px">
      <div class="jb-corner"></div>${cols.map(c=>`<div class="jb-head"><strong>${esc(c.name)}</strong></div>`).join('')}
      <div class="jb-times">${hours}</div>
      ${cols.map(c=>`<div class="jb-col" data-room="${esc(c.code)}">${lines}${closed}${nowLine}${blocks.filter(b=>!b.roomCode||b.roomCode===c.code).map(blockCard).join('')}${(()=>{const st=stripsOf(c.code);return st.red.map((g,i)=>stripHtml(g,'cancelled',i,c.code,3)).join('')+st.blue.map((g,i)=>stripHtml(g,'waitlist',i,c.code,st.red.length?3+LANE:3)).join('')+list.filter(b=>b.roomCode===c.code).map(b=>card(b,st)).join('');})()}</div>`).join('')}
    </div></div>${list.length||blocks.length||cancelled.length||waiting.length?'':'<p class="muted small jb-empty">На этот день бронирований нет — нажмите на свободное время, чтобы создать.</p>'}`;
    const scroller=board.querySelector('.jb-scroll');
    // 3.3: the board ends above the bottom menu and the iPhone home bar.
    const navH=document.querySelector('.app-header nav')?.offsetHeight||0,topY=scroller.getBoundingClientRect().top+window.scrollY;
    scroller.style.maxHeight=`calc(100dvh - ${Math.round(Math.min(topY,360)+navH+14)}px - env(safe-area-inset-bottom))`;
    let touch=null;
    scroller.ontouchstart=e=>{touch=e.touches.length===1?{x:e.touches[0].clientX,y:e.touches[0].clientY,t:Date.now()}:null;};
    scroller.ontouchend=e=>{if(!touch)return;const t=e.changedTouches[0],dx=t.clientX-touch.x,dy=t.clientY-touch.y,sideways=scroller.scrollWidth>scroller.clientWidth+2;
      if(!sideways&&Math.abs(dx)>70&&Math.abs(dy)<40&&Date.now()-touch.t<600)go(addDays(state.date,dx<0?1:-1));touch=null;};
    // The same day keeps its scroll; another day opens at «now» or at its first booking.
    if(prevTop!=null&&shownDate===state.date){scroller.scrollTop=prevTop;scroller.scrollLeft=prevLeft||0;}
    else{const firstAt=list.filter(b=>b.status!=='cancelled').map(b=>y(b.startsAt)).sort((a,b)=>a-b)[0];
      scroller.scrollTop=state.date===today()?Math.max(0,(now-origin)/36e5*H-H):firstAt!=null?Math.max(0,firstAt-H/2):0;}
    shownDate=state.date;
    $$('[data-booking]',board).forEach(b=>b.onclick=e=>{e.stopPropagation();ctx.openDetail(b.dataset.booking);});
    $$('[data-block]',board).forEach(b=>b.onclick=e=>{e.stopPropagation();ctx.showBlock(blocks.find(x=>x.id===b.dataset.block));});
    $$('[data-strip]',board).forEach(b=>b.onclick=e=>{e.stopPropagation();const [kind,code,i]=b.dataset.strip.split(':'),st=stripsOf(code),g=(kind==='cancelled'?st.red:st.blue)[Number(i)];if(g)openStrip(kind,g);});
    // ТЗ 07.11.2026: the day strip sits right above the bottom menu on any phone.
    fitBoard();
    // Empty time: the start is the tap point rounded down to the booking grid.
    $$('.jb-col',board).forEach(col=>col.onclick=e=>{
      if(e.target.closest('.jb-ev'))return;
      const rect=col.getBoundingClientRect(),minutes=(e.clientY-rect.top)/H*60,step=Math.max(5,ctx.config.schedule?.startGridMinutes||30);
      const at=origin+Math.floor(minutes/step)*step*60000;
      // ТЗ 14.11.2026: past time can be booked by staff; future time only within the hours.
      if(at>=Date.now()&&(!r.open||at<r.open.start||at>=r.open.end)){toast('В это время студия не работает.');return;}
      ctx.openBooking(null,{date:state.date,roomCode:col.dataset.room,startsAt:new Date(at).toISOString()});
    });
  }
  // A red strip: one cancellation opens straight away, several — a list of trainers.
  // A blue strip: the trainers waiting for that time, each opens its request.
  function openStrip(kind,g){
    const who=x=>esc(x.holder==='none'?'Тренер не указан':x.holder==='guest'?(x.guestName||x.trainerName||'Без аккаунта'):(x.trainerName||'Без аккаунта'));
    const span=x=>`${time(x.startsAt,zone)}–${time(x.endsAt,zone)}`;
    if(kind==='cancelled'){
      if(g.items.length===1){ctx.openDetail(g.items[0].id);return;}
      modal(`Отменено · ${g.items.length}`,`<p class="muted small">${esc(span(g))}. Выберите отмену, чтобы посмотреть подробности.</p><div class="strip-list">${g.items.map(x=>`<button type="button" class="strip-row" data-open="${esc(x.id)}"><strong>${who(x)}${x.trainerPhone4?` · ${esc(x.trainerPhone4)}`:''}</strong><span class="small muted">${esc(span(x))}${x.cancelledByName?` · отменил(а) ${esc(x.cancelledByName)}`:''}</span></button>`).join('')}</div>`);
      $$('[data-open]').forEach(b=>b.onclick=()=>ctx.openDetail(b.dataset.open));return;
    }
    const st={offered:'время закреплено, ждем подтверждения',waiting:'в очереди'};
    modal(`Лист ожидания · ${g.items.length}`,`<p class="muted small">${esc(span(g))}. В порядке заявок; нажмите, чтобы открыть заявку.</p><div class="strip-list">${g.items.map((x,i)=>`<button type="button" class="strip-row" data-wl="${esc(x.id)}"><strong>${i+1}. ${esc(x.trainerName)}${(d=>d.length>=4?` · ${d.slice(-4)}`:'')(String(x.trainerPhone||'').replace(/\D/g,''))}</strong><span class="small muted">${esc(span(x))} · ${esc(st[x.status]||x.status)}</span></button>`).join('')}</div>`);
    $$('[data-wl]').forEach(b=>b.onclick=()=>{closeModal();location.hash=`#/waitlist/${b.dataset.wl}`;});
  }
  return {mount,refresh:()=>load(true),state};
}
