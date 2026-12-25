import {esc,time,fullDate,dateKey,statusText,plural} from './ui.js';
import {DEFS,WINTER,SAND,TICKET,BAG} from './maket-art.js';

// ТЗ 25.12.2026: детали нового оформления кабинета тренера — те же иконки, карточки и строки, что в утвержденном HTML-макете.
export {SAND,TICKET,BAG};
const LINE=['M9 6L15 12 9 18','M3 3H9V9H3ZM15 3H21V9H15ZM3 15H9V21H3ZM15 15H17V18H21V21M15 21H16M21 15V16'];
export const BELL='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 17Q7 15 6 10A6 6 0 0 1 18 10Q18 15 20 17ZM10 20Q12 23 14 20"/></svg>';
export const QR=`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${LINE[1]}"/></svg>`;
export const CROSS='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5L19 19M19 5L5 19"/></svg>';
export const PLUS='<svg viewBox="0 0 28 28" aria-hidden="true"><path d="M14 5v18M5 14h18"/></svg>';
const DOCK={home:'<path class="tint" d="M4.6 13q0-2 1.65-3.3L12 5.2q2-1.6 4 0l5.75 4.5q1.65 1.3 1.65 3.3v7q0 3.5-3.5 3.5H8.1q-3.5 0-3.5-3.5Z"/><path d="M10.9 23.3v-6a3.1 3.1 0 0 1 6.2 0v6"/>',
  calendar:'<rect class="tint" x="4" y="6" width="20" height="18" rx="5"/><path d="M9 3.5v5M19 3.5v5M4.5 12h19M9 16.4h.3M14 16.4h.3M9 20h.3M14 20h.3"/><circle cx="19" cy="16.5" r="1.25" fill="currentColor" stroke="none"/>',
  plus:'<path d="M14 5v18M5 14h18"/>',
  chat:'<path class="tint" d="M14 4C7.6 4 3.5 8.3 3.5 13.4c0 2.5.8 4.3 2.4 6.1l-1 4.4 5.6-2A13 13 0 0 0 14 22.4c6.1 0 10.5-4 10.5-9S20 4 14 4Z"/><path d="M8.2 13.7C12.8 7.8 15 18.5 19.8 12.6"/>',
  user:'<circle class="tint" cx="14" cy="8.6" r="4.65"/><path class="tint" d="M5 22.1c.3-3.6 4.1-5.8 9-5.8s8.7 2.2 9 5.8c.1 1.2-.8 1.6-2.6 1.6H7.6c-1.8 0-2.7-.4-2.6-1.6Z"/>',
  team:'<circle class="tint" cx="10.5" cy="9.2" r="3.9"/><path class="tint" d="M3.6 22c.3-3.3 3-5.3 6.9-5.3s6.6 2 6.9 5.3c.1 1.1-.7 1.5-2 1.5H5.6c-1.3 0-2.1-.4-2-1.5Z"/><path d="M18.3 5.8a3.7 3.7 0 0 1 0 7M20 16.9c2.6.6 4.2 2.2 4.4 4.7"/>',
  card:'<rect class="tint" x="3.5" y="6.5" width="21" height="15.5" rx="4.5"/><path d="M3.9 11.5h20.2M8 17h4.5"/>'};
export const dockIcon=k=>`<svg viewBox="0 0 28 28" aria-hidden="true">${DOCK[k]}</svg>`;
export const arrow=(back=false)=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="transform:rotate(${back?180:0}deg)"><path d="M9 5l7 7-7 7"/></svg>`;
const PATHS={tick:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M8 12l2.8 2.8L16 9.5',clock:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 6.8V12l3.6 2.3',
  edit:'M15.5 4.5l4 4M4 20l4.4-1L21 6.4a1.5 1.5 0 0 0 0-2.1l-1.3-1.3a1.5 1.5 0 0 0-2.1 0L5 15.6Z',eye:'M2 12Q12 -3 22 12Q12 27 2 12ZM15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  book:'M6 5h12q3 0 3 3v10q0 3-3 3H6q-3 0-3-3V8q0-3 3-3ZM8 3v4m8-4v4M3 10h18M8 14h3m-3 3h6',res:'M4 11v9q0 1 1 1h14q1 0 1-1v-9M2 11l9-8q1-1 2 0l9 8M9 14l2 2 4-4',
  clients:'M3 20v-1a5 5 0 0 1 5-5h2a5 5 0 0 1 5 5v1M12.5 7.5a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0M16 4.5a3.4 3.4 0 0 1 0 6.5m1 3a5 5 0 0 1 4 5v1',
  history:'M3 5v5h5M3 10a9 9 0 1 1 2 8M12 7v5l4 2',settings:'M3 7h8m4 0h6M3 17h3m4 0h11M15 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0M10 17a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
  help:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M9 9a3 3 0 1 1 4 3q-1 .4-1 2m0 3v.1',docs:'M14 3H7q-2 0-2 2v14q0 2 2 2h10q2 0 2-2V8ZM14 3v5h5M9 12h6m-6 4h4',
  id:'M5 5h14q3 0 3 3v8q0 3-3 3H5q-3 0-3-3V8q0-3 3-3ZM5 16q3-5 6 0M10 10a2 2 0 1 1-4 0 2 2 0 1 1 4 0M14 10h5m-5 4h3',
  wallet:'M18 7V5a2 2 0 0 0-2-2L5 5a2.5 2.5 0 0 0-2 2.5V18q0 3 3 3h12q3 0 3-3V9q0-2-2-2H4m17 5h-5a2 2 0 0 0 0 4h5',info:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 11v5.5M12 7.5v.1'};
export const icon=k=>`<svg class="solIcon" viewBox="0 0 24 24" aria-hidden="true"><path d="${PATHS[k]}"/></svg>`;
export const rayUnit=`<svg class="rayUnit" viewBox="0 0 40 40" role="img" aria-label="лучей"><circle cx="20" cy="20" r="7"/>${Array.from({length:10},(_,i)=>`<path d="M17 14 Q19 10 18.7 5 Q18 2 20 1 Q21 7 22.8 14Z" transform="rotate(${36*i} 20 20)"/>`).join('')}</svg>`;
export const pw='<span class="sunArt" aria-hidden="true"><i class="fan"></i><i class="beam"></i></span>';
export const brandmark='<img src="/sol-stand/assets/maket/brandmark.webp" alt="" class="brandmark">';
export const HALLS={REFORMER_1:['/sol-stand/assets/maket/hall-reformer-1.webp',68,81],SPLIT_REFORMER:['/sol-stand/assets/maket/hall-split.webp',67,76],MAT_2:['/sol-stand/assets/maket/hall-mat-2.webp',71,75],MAT_1:['/sol-stand/assets/maket/hall-mat-1.webp',65,68]};
export const HALL_ORDER=['MAT_1','MAT_2','REFORMER_1','SPLIT_REFORMER'];
export const byHall=list=>[...list].sort((a,b)=>(HALL_ORDER.indexOf(a.code)+99)%99-(HALL_ORDER.indexOf(b.code)+99)%99);
export const hallPhoto=(code,name='')=>{const h=HALLS[code];return `<div class="hallphoto">${h?`<img alt="${esc(name)}" style="inset:0;width:100%;height:100%;object-fit:cover;object-position:50% ${h[1]}%" src="${h[0]}">`:''}</div>`;};
export const hallThumb=code=>{const h=HALLS[code];return h?`<img src="${h[0]}" style="object-position:50% ${h[2]}%" alt="" loading="lazy">`:'';};
// Заголовок раздела со стрелкой назад; ref — куда уйти, если истории нет.
export const back=(title,ref='home',cls='')=>`<div class="rh ${cls}"><button type="button" class="arr" data-back="${esc(ref)}" aria-label="Назад">${arrow(true)}</button><h1>${title}</h1></div>`;
export const flow=html=>`<div class="flow">${html}</div>`;
export const screen=(title,html,ref='profile')=>flow(`${back(title,ref)}<div class="practiceSOL">${html}</div>`);
export const box=(html,extra='')=>`<div class="icebox solBox ${extra}">${html}</div>`;
export const fold=(t,h,cls='',open=false)=>`<details class="foldSOL ${cls}"${open?' open':''}><summary>${t}${arrow()}</summary><div>${h}</div></details>`;
export const tabs=(names,sel,attr,label='')=>`<div class="mybook"><div class="bfilter" role="group"${label?` aria-label="${esc(label)}"`:''}>${names.map(([k,t])=>`<button type="button" data-${attr}="${esc(k)}" aria-pressed="${k===sel}">${t}</button>`).join('')}</div></div>`;
export const row=(ico,title,href,sub='',avatar='')=>`<a class="solRow" href="${esc(href)}">${ico?icon(ico):avatar}<span>${title}${sub?`<small>${sub}</small>`:''}</span>${arrow()}</a>`;
export const rows=list=>`<div class="mybook"><div class="icebox bres accountRows">${list.map(x=>row(...x)).join('')}</div></div>`;
export const medallion=(name,url='')=>url?`<img class="solMedallion avatarPic" src="${esc(url)}" alt="">`:`<i class="solMedallion" aria-hidden="true">${esc(String(name||'S').trim().split(/\s+/).slice(0,2).map(x=>x[0]).join('').toUpperCase())}</i>`;
export const person=(name,sub,content,url='')=>`<div class="personSOL"><div class="pcard ruby">${pw}${medallion(name,url)}<div><b>${esc(name)}</b><small>${sub}</small></div></div><div class="icebox">${content}</div></div>`;
export const loading=(text='Загружаем…')=>`<div class="icebox mk-load" role="status"><i aria-hidden="true"></i>${text}</div>`;
export const failed=(e,id='mk-retry')=>`<div class="icebox mk-fail" role="alert"><p>${esc(e.message||e)}</p><button type="button" class="sbutton" id="${id}">Повторить</button></div>`;
export const nothing=(title,text='',extra='',ico=dockIcon('calendar'))=>`<div class="icebox nothing">${ico?`<span>${ico}</span>`:''}<b>${title}</b>${text?`<p>${text}</p>`:''}${extra}</div>`;
export const cardColor=group=>/^SPLIT/.test(group||'')?'ruby':/^REFORMER/.test(group||'')?'silver':'';
const CHECK='<path d="M4 12.5l5 5 11-11"/>',CLOCK='<circle cx="12" cy="12" r="7.5" stroke-width="1.35"/><path d="M12 7.5V12l3 2"/>';
export const CHECK_SVG=`<svg viewBox="0 0 24 24" aria-hidden="true">${CHECK}</svg>`,CLOCK_SVG=`<svg viewBox="0 0 24 24" aria-hidden="true">${CLOCK}</svg>`;
const PAID=new Set(['paid','none','refund_due','refunded']);
export function payState(b){
  if(b.status==='cancelled')return ['Отменено',false];if(b.status==='no_show')return ['Неявка',false];
  if(PAID.has(b.paymentStatus))return ['Оплачено',true];if(b.paymentStatus==='partial')return ['Частично оплачено',false];
  return [Date.parse(b.endsAt)>Date.now()?'Ожидает оплаты':'Не оплачено',false];
}
export const dayText=(iso,zone)=>dateKey(new Date(),zone)===dateKey(iso,zone)?'Сегодня':fullDate(iso,zone).replace(/\s?г\.$/,' г.');
export const span=(b,zone)=>`${time(b.startsAt,zone)}–${time(b.endsAt,zone)}`;
// Карточка брони в списках: зал, дата, время, состояние оплаты и фото.
export function bres(b,zone){const [label,ok]=payState(b);
  return `<button type="button" class="bres icebox" data-booking="${esc(b.id)}"><div><h2>${esc(b.roomName||b.roomCode)}</h2><div>${esc(dayText(b.startsAt,zone))}</div><div>${span(b,zone)}</div><span class="bstatus ${ok?'paid':''}">${ok?CHECK_SVG:CLOCK_SVG}${label}</span></div>${hallThumb(b.roomCode)}</button>`;}
// Цветная карточка внутри окна брони: МАТ — графит, REFORMER 1 — молочная, SPLIT REFORMER — бордо.
export function rentalCard(b,zone,{flags=true}={}){const [label,ok]=payState(b);
  return `<div class="pcard bookingTint ${cardColor(b.roomCode)}">${pw}<div class="kicker">${esc(b.roomName||b.roomCode)}</div>${esc(fullDate(b.startsAt,zone))}<strong>${span(b,zone)}</strong>${flags?`<div class="rflags"><span>${statusText[b.status]||esc(b.status)}</span>${b.status==='cancelled'?'':`<span class="${ok?'settled':'unpaid'}">${label}</span>`}</div>`:''}</div>`;}
export const fields=list=>`<dl class="fields icebox">${list.filter(Boolean).map(([k,v])=>`<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>`;
export const hoursOf=min=>{const h=min/60;return Number.isInteger(h)?String(h):String(Math.round(h*10)/10).replace('.',',');};
export const hoursWord=min=>{const h=min/60;return Number.isInteger(h)?plural(h,'час','часа','часов'):'часа';};
export const MAT_NOTE='<div class="pnote icebox">Стоимость абонемента рассчитана на занятия с 1 клиентом. Каждый дополнительный клиент оплачивается отдельно по действующему прайсу SÕL.</div>';
export const TERMS='<div class="terms icebox"><h2>Условия использования абонемента</h2><b>Списание времени</b><p>Время аренды списывается в соответствии с длительностью бронирования. Последние 5 минут включены в аренду и предусмотрены для освобождения зала и технической проверки.</p><b>Срок действия — 60 дней</b><p>С момента первого посещения.</p><b>Заморозка — 7 дней</b><p>С продлением срока действия абонемента на период заморозки.</p></div>';
export const TECH='<div class="icebox pnote">Время бронирования включает 5 минут на техническую проверку зала администратором. Пожалуйста, освобождайте зал за 5 минут до окончания бронирования.</div>';
// Карточка действующего абонемента: одна и та же на главной и в профиле.
export function passTile(subs){
  const x=subs?.find(s=>['active','scheduled','frozen'].includes(s.status))||subs?.find(s=>s.status==='pending'),more='<span class="morepass">Подробнее <span class="lensArrow" aria-hidden="true">→</span></span>';
  const text=subs===null?'<span class="nodata">Не удалось загрузить. Откройте раздел</span>':subs===undefined?'<span class="nodata">Загружаем…</span>'
    :x?`<h2>${esc(passName(x))}</h2>${x.status==='pending'?'Ожидает оплаты в студии':`${x.status==='frozen'?'Заморожен · осталось':'Осталось'} ${hoursOf(Math.max(0,x.remainingMinutes))} из ${hoursOf(x.creditMinutes)} часов`}<span class="ring" style="background:conic-gradient(white ${100*Math.max(0,x.remainingMinutes)/x.creditMinutes}%,#ffffff45 0)"></span>`:'<span class="nodata">Действующих абонементов пока нет</span>';
  return `<a class="pass" href="#/subscriptions">${pw}<div class="label">Абонемент</div>${text}${more}</a>`;
}
export const passName=s=>({MAT:'МАТ',REFORMER_1:'REFORMER 1',SPLIT_REFORMER:'SPLIT REFORMER'})[s.roomGroup]||s.name;
export const shell=({studio,nav,actions})=>`${DEFS}<main id="solApp">${WINTER}<header><img id="logo" src="/sol-stand/assets/maket/logo.png" alt="SÕL">${studio}<div id="actions">${actions}</div></header><div id="network-banner" class="network-banner" role="status" hidden></div><div id="app-banner" class="app-banner" role="region" aria-label="Подсказка" hidden></div><article id="main"></article><nav aria-label="Основная навигация">${nav}</nav></main>`;
export const studioMenu=()=>`<details id="studio"><summary>Пятницкая, 46 <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 9L12 16L19 9"/></svg></summary><aside><small>Выбор студии · Москва</small><button type="button" data-studio-close>Пятницкая, 46, стр. 2 <b>✓</b><br><small>2-й этаж</small></button></aside></details>`;
