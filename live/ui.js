export const $ = (s,root=document)=>root.querySelector(s);
export const $$ = (s,root=document)=>[...root.querySelectorAll(s)];
export const esc = s => String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const key = () => crypto.randomUUID();
// ТЗ 25.12.2026: суммы пишутся как «5 000 руб.» и не разрываются переносом.
export const money = (v) => `${new Intl.NumberFormat('ru-RU',{minimumFractionDigits:v%100?2:0,maximumFractionDigits:v%100?2:0}).format(Number(v||0)/100).replace(/^(−|-)?(\d)\s(\d{3})(?!\d)/,'$1$2\u00a0$3').replace(/\s/g,'\u00a0')}\u00a0руб.`;
// Тексты, которые прислал сервер (уведомления, напоминания): то же написание, что в интерфейсе.
export const tidy = t => String(t??'').replace(/ё/g,'е').replace(/Ё/g,'Е').replace(/(\d)[,.]00(?=[\s\u00a0\u202f]*₽)/g,'$1').replace(/[\s\u00a0\u202f]*₽\.?/g,'\u00a0руб.');
export const mk = () => document.documentElement.classList.contains('mk');
export function dateKey(value=new Date(),zone='Europe/Moscow') { const p = new Intl.DateTimeFormat('en-CA',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date(value)); return ['year','month','day'].map(k=>p.find(x=>x.type===k).value).join('-'); }
export const addDays = (date,n)=>new Date(Date.parse(`${date}T12:00:00Z`)+n*864e5).toISOString().slice(0,10);
export const time = (iso,zone)=>new Intl.DateTimeFormat('ru-RU',{timeZone:zone,hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date(iso));
export const fullDate = (iso,zone)=>new Intl.DateTimeFormat('ru-RU',{timeZone:zone,day:'numeric',month:'long',year:'numeric'}).format(new Date(iso));
export const shortDate = d=>new Intl.DateTimeFormat('ru-RU',{day:'numeric',month:'short',weekday:'short',timeZone:'UTC'}).format(new Date(`${d}T12:00Z`));
export function zonedISO(date,clock,zone) {
  const wall=Date.parse(`${date}T${clock}:00Z`); let guess=wall;
  for(let i=0;i<3;i++) { const dt=dateKey(new Date(guess),zone); const tm=time(new Date(guess),zone); guess += wall-Date.parse(`${dt}T${tm}:00Z`); }
  return new Date(guess).toISOString();
}
export const statusText = {confirmed:'Подтверждено',cancelled:'Отменено',completed:'Завершено',no_show:'Не пришел'};
export const paymentText = {awaiting:'Ожидает оплаты',partial:'Частично оплачено',paid:'Оплачено',refund_due:'К возврату',refunded:'Возвращено',none:'Нет к оплате'};
export const methodText = {cash:'Наличные',card:'Карта',transfer:'Перевод',link:'По ссылке',deposit:'Депозит',cashback:'Кэшбэк',online:'Онлайн',external:'Вне приложения'};
let toastTimer;
export function toast(message) {const el=$('#toast');el.textContent=message;el.hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.hidden=true,6500);}
export function errorBox(el,error) {if(!el){toast(error.message||String(error));return;}el.hidden=false;el.textContent=error.message||String(error);el.setAttribute('role','alert');}
export function clearError(el) {if(!el)return;el.hidden=true;el.textContent='';}
let modalCleanup=null;
function finishModal(){const callback=modalCleanup;modalCleanup=null;if(callback)callback();}
// iPhone (07.10.2026): while a window is open the page underneath must not
// scroll — Safari otherwise scrolls it, moves its toolbar and the window
// «floats». The page is pinned and restored at the same place on close.
let pinnedY=null;
function pinPage(){if(pinnedY!==null)return;pinnedY=window.scrollY;const b=document.body.style;b.position='fixed';b.top=`-${pinnedY}px`;b.left='0';b.right='0';b.width='100%';document.documentElement.classList.add('modal-open');}
function unpinPage(){if(pinnedY===null)return;const y=pinnedY;pinnedY=null;const b=document.body.style;b.position='';b.top='';b.left='';b.right='';b.width='';document.documentElement.classList.remove('modal-open');window.scrollTo(0,y);}
// 21.10.2026: on a phone the window follows the visible area, so its sticky
// buttons stay above the keyboard.
if(typeof window!=='undefined'&&window.visualViewport){const vv=window.visualViewport,fit=()=>document.documentElement.style.setProperty('--modal-vh',`${Math.round(vv.height)}px`);vv.addEventListener('resize',fit);fit();}
let modalDirty=false;
// A click lands on the <dialog> itself both on its padding and on the backdrop: only outside its box counts.
const outside=(d,e)=>{const r=d.getBoundingClientRect();return e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom;};
export function modal(title,content,{wide=false,onClose}={}) {
  // One window stays open while its content changes (booking → payment → result):
  // closing and reopening a modal dialog in the same moment stalls Safari on iPhone.
  const d=$('#modal'); finishModal();
  d.classList.toggle('wide',wide);
  $('#dialog-body').innerHTML=`<div class="dialog-head shead"><h2 id="dialog-title">${esc(title)}</h2><button type="button" class="icon-button close-btn sbutton" aria-label="Закрыть" data-close>${CLOSE_ICON}</button></div>${content}`;
  modalCleanup=onClose||null;
  // ТЗ 26.11.2026: a click on the dimmed background or Esc closes the window; if the
  // person typed something not saved yet, we ask first. Clicks inside never close it.
  modalDirty=false;
  const dirty=e=>{if(e.isTrusted&&e.target.closest?.('form'))modalDirty=true;};
  d.oninput=dirty;d.onchange=dirty;d.onsubmit=()=>{modalDirty=false;};
  const mayClose=()=>!d.querySelector('[aria-busy="true"]')&&(!modalDirty||confirm('Закрыть окно? Несохраненные изменения пропадут.'));
  const shut=()=>{finishModal();d.close();unpinPage();};
  d.onclose=()=>{if(!d.open){finishModal();unpinPage();}};
  $('[data-close]',d).onclick=()=>{if(mayClose())shut();};
  d.oncancel=e=>{e.preventDefault();if(mayClose())shut();};
  d.onmousedown=e=>{d.dataset.downOutside=String(e.target===d&&outside(d,e));};
  d.onclick=e=>{if(e.target===d&&d.dataset.downOutside==='true'&&outside(d,e)&&mayClose())shut();};
  if(!d.open){pinPage();d.showModal();}else d.scrollTop=0;
  return d;
}
export const closeModal = ()=>{finishModal();const d=$('#modal');if(d.open)d.close();unpinPage();};
export function busy(form,yes,label) {for(const input of form.querySelectorAll('input,select,textarea,button:not([type="submit"])')){if(yes){input.dataset.busyDisabled=String(input.disabled);input.disabled=true;}else if(input.dataset.busyDisabled!==undefined){input.disabled=input.dataset.busyDisabled==='true';delete input.dataset.busyDisabled;}}const b=form.querySelector('[type="submit"]'); if(!b)return; if(yes){b.dataset.oldText=b.textContent;b.textContent=label||'Сохраняем…';} else if(b.dataset.oldText)b.textContent=b.dataset.oldText;if(!yes&&b.dataset.offlineDisabled!==undefined)b.dataset.offlineDisabled='false';b.disabled=yes;form.setAttribute('aria-busy',String(yes));}
export function option(value,label,selected=false) {return `<option value="${esc(value)}"${selected?' selected':''}>${esc(label)}</option>`;}
// 12.10.2026: a notification leads to its event — a booking, a chat, a client or a section.
export function linkifyBooking(url) {try{const parsed=new URL(url||'',location.origin);if(parsed.origin!==location.origin)return '#/calendar';if(/^#\/(luchi|kiosk)(\?(tab=[a-z]+|order=[0-9a-f-]{36}))?$/.test(parsed.hash))return parsed.hash;return /^#\/((bookings|chat|clients|waitlist|trainers)\/[a-zA-Z0-9-]+|residency|presale|clients|anketa|subscriptions|wallet|payments|history|messages|calendar|home|sessions|my-trainers|waitlist|trainers|finance)$/.test(parsed.hash)?parsed.hash:'#/calendar';}catch{return '#/calendar';}}
// 12.10.2026: a round profile photo, or the first letter of the name.
export const avatarHtml=(url,name='',cls='')=>`<span class="ava${cls?` ${cls}`:''}" aria-hidden="true">${url?`<img src="${esc(url)}" alt="" loading="lazy" decoding="async">`:`<span>${esc((String(name).trim()[0]||'S').toUpperCase())}</span>`}</span>`;
// Show/hide toggle for every password field, including ones rendered later.
const EYE='<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/></svg>';
const EYE_OFF='<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3l18 18"/><path d="M10.6 5.1A10.8 10.8 0 0 1 12 5c6.4 0 10 7 10 7a17.6 17.6 0 0 1-3.2 4.2M6.6 6.6C3.9 8.4 2 12 2 12s3.6 7 10 7a10 10 0 0 0 5.4-1.6"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/></svg>';
export function enhancePasswords(root=document){
  for(const input of root.querySelectorAll('input[type="password"]:not([data-eye])')){
    input.dataset.eye='1';
    const wrap=document.createElement('span');wrap.className='password-field';input.replaceWith(wrap);wrap.append(input);
    const button=document.createElement('button');button.type='button';button.className='password-eye';
    const sync=()=>{const shown=input.type==='text';button.innerHTML=shown?EYE_OFF:EYE;button.setAttribute('aria-label',shown?'Скрыть пароль':'Показать пароль');button.setAttribute('aria-pressed',String(shown));};
    button.onclick=()=>{input.type=input.type==='password'?'text':'password';sync();input.focus({preventScroll:true});};
    sync();wrap.append(button);
  }
}
export function watchPasswords(){enhancePasswords();new MutationObserver(()=>enhancePasswords()).observe(document.body,{childList:true,subtree:true});}

// 07.10.2026 redesign helpers.
export const plural=(n,one,few,many)=>{const a=Math.abs(n)%100,b=a%10;return a>10&&a<20?many:b===1?one:b>=2&&b<=4?few:many;};
// Subscription hours: «8 часов», «3 часа 30 минут», «30 минут».
export function hoursText(minutes){const h=Math.floor(minutes/60),m=minutes%60;const parts=[];if(h)parts.push(`${h} ${plural(h,'час','часа','часов')}`);if(m||!h)parts.push(`${m} ${plural(m,'минута','минуты','минут')}`);return parts.join(' ');}
export const ROOM_PHOTOS={MAT_1:'/sol-stand/assets/rooms/mat1.jpg',MAT_2:'/sol-stand/assets/rooms/mat2.jpg',REFORMER_1:'/sol-stand/assets/rooms/reformer1.jpg',SPLIT_REFORMER:'/sol-stand/assets/rooms/split_reformer.jpg'};
const PAID=new Set(['paid','none','refund_due','refunded']);
// One booking card everywhere: room, «Сегодня» or the date, the interval, payment; photo on the right.
export function bookingCard(b,zone){
  const today=dateKey(new Date(),zone)===dateKey(b.startsAt,zone),photo=ROOM_PHOTOS[b.roomCode];
  const pay=b.status==='cancelled'?'<span class="pay-state muted">Отменено</span>':PAID.has(b.paymentStatus)?'<span class="pay-state pay-ok">Оплачено</span>'
    // ТЗ 15.11.2026: a rental still ahead waits for payment; one that is over is a debt.
    :Date.parse(b.endsAt)>Date.now()&&b.status==='confirmed'?`<span class="pay-state pay-no">${b.paymentStatus==='partial'?'Частично оплачено':'Ожидает оплаты'}</span>`:'<span class="pay-state pay-no">Не оплачено</span>';
  return `<button type="button" class="b-card${b.status==='cancelled'?' is-cancelled':''}" data-booking="${esc(b.id)}"><span class="b-card-text"><strong>${esc(b.roomName||b.roomCode)}</strong><span>${today?'Сегодня':esc(fullDate(b.startsAt,zone))}</span><span>${time(b.startsAt,zone)}–${time(b.endsAt,zone)}</span>${pay}</span>${photo?`<img class="b-card-photo" src="${photo}" alt="" loading="lazy">`:''}</button>`;
}
// 12.10.2026: the round «back» button (left of a title).
export const CLOSE_ICON='<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg>';
// 23.10.2026: 30/60/90/120 minutes include the 5 minutes for the room check
// (the studio's separate turnover is 0 then); the note says so wherever the
// rental is chosen, confirmed or shown.
export const TECH_NOTE='Время бронирования включает 5 минут на техническую проверку зала администратором. Пожалуйста, освобождайте зал за 5 минут до окончания бронирования.';
export const techNote=cfg=>cfg?.bufferMinutes===0?`<p class="tech-note">${TECH_NOTE}</p>`:'';
// What a rental takes from an hour subscription, by the studio's durations.
export function chargeRules(cfg){
  const buffer=cfg?.bufferMinutes??5,durations=[...new Set((cfg?.services||[]).filter(x=>x.enabled!==false).map(x=>x.durationMinutes))].sort((a,b)=>a-b);
  return durations.map(d=>[d,Math.ceil((d+buffer)/30)*30]);
}
// 23.10.2026 (§6.4): a rental paid by the rests of two subscriptions.
export const subscriptionNumber=n=>n?`№ ${String(n).padStart(6,'0')}`:'';
export const subscriptionLabel=s=>s?.parts?.length>1?s.parts.map(p=>`${p.name} — ${hoursText(p.minutes)}`).join(' + '):`${s?.name||''}${s?.number?` ${subscriptionNumber(s.number)}`:''}${s&&s.remainingMinutes!=null?` · осталось ${hoursText(s.remainingMinutes)}`:''}`;
export const BACK_ICON='<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M14.5 6 8.5 12l6 6"/></svg>';
export const backButton=(parent='')=>`<button type="button" class="back-btn"${parent?` data-back="${esc(parent)}"`:''} aria-label="Назад">${BACK_ICON}</button>`;
export const SUB_ART={MAT:'/sol-stand/assets/subscriptions/mat.webp',REFORMER_1:'/sol-stand/assets/subscriptions/reformer-1.webp',SPLIT_REFORMER:'/sol-stand/assets/subscriptions/split-reformer.webp'};
