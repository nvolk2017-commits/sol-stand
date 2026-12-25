import {$,esc,modal} from './ui.js';

// 08.10.2026: documents open inside the app. A new window (target=_blank)
// inside the installed iPhone app shows a white screen.
// ТЗ 25.12.2026, раздел 10: у каждого документа есть версия, дата вступления в силу, статус и источник.
const SITE='https://solcoworking.ru',ON_SITE='Опубликовано',SOON='Готовится к публикации';
export const DOCS=[
  ['agreement','Пользовательское соглашение',{version:'Готовится новая',effective:'После публикации',status:SOON,source:'Студия SÕL',url:null}],
  ['offer','Публичная оферта',{version:'Указана на сайте',effective:'Указана на сайте',status:ON_SITE,source:'Сайт SÕL',url:`${SITE}/oferta`}],
  ['booking-rules','Правила бронирования',{version:'7 ноября 2026 г.',effective:'7 ноября 2026 г.',status:'Действует',source:'Приложение SÕL',url:null}],
  ['privacy','Политика конфиденциальности',{version:'Указана на сайте',effective:'Указана на сайте',status:ON_SITE,source:'Сайт SÕL',url:`${SITE}/politika`}],
  ['consent','Согласие на обработку персональных данных',{version:'Готовится новая',effective:'После публикации',status:SOON,source:'Студия SÕL',url:null}],
  ['cookie','Политика использования файлов cookie',{version:'Указана на сайте',effective:'Указана на сайте',status:ON_SITE,source:'Сайт SÕL',url:`${SITE}/cookie`}],
  ['subscription-terms','Условия использования абонемента',{version:'Проект',effective:'После утверждения студией',status:'На утверждении',source:'Приложение SÕL',url:null}],
  ['luchi-rules','Правила программы «Лучи»',{version:'Проект',effective:'После утверждения студией',status:'На утверждении',source:'Приложение SÕL',url:null}]];
const TEXTS={
  'subscription-terms':'<h2>Списание времени</h2><p>Время аренды списывается в соответствии с длительностью бронирования. Последние 5 минут включены в аренду и предусмотрены для освобождения зала и технической проверки.</p><h2>Срок действия — 60 дней</h2><p>С момента первого посещения.</p><h2>Заморозка — 7 дней</h2><p>С продлением срока действия абонемента на период заморозки.</p>',
  'luchi-rules':'<p>Лучи — бонусы SÕL. Их можно обменять на подарки и привилегии в разделе «Мои лучи».</p><h2>Как начисляются</h2><p>1% от суммы, которую вы заплатили за завершенную аренду. Например, за 1 200 руб. вы получите 12 лучей. С части, оплаченной прежним кэшбэком, Лучи не начисляются.</p><h2>Как потратить</h2><p>Выберите подарок в каталоге и подтвердите обмен. Лучи спишутся сразу, товар отложат для вас на 48 часов. Заберите его у администратора.</p><p>До выдачи заказ можно отменить — Лучи вернутся полностью. Если не забрать вовремя, они вернутся сами.</p><h2>Важно знать</h2><ul><li>Лучи не сгорают.</li><li>Их нельзя обменять на деньги, купить или передать другому.</li><li>Лучи можно обменять на скидку 10% за 200 лучей для одной неоплаченной брони. Напрямую оплатить лучами аренду, абонементы или долги нельзя. Доплатить рублями недостающее нельзя.</li><li>После возврата денег или отмены занятия начисление пересчитывается, поэтому баланс может стать меньше нуля. Это не долг. Следующие начисления его закроют.</li></ul>'};
const infoOf=id=>DOCS.find(d=>d[0]===id)?.[2]||null;
const passport=i=>`<dl class="doc-passport">${[['Версия',i.version],['Вступает в силу',i.effective],['Статус',i.status],['Источник',i.source]].map(([k,v])=>`<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>`;
let source=null;
async function textOf(id){
  if(TEXTS[id])return TEXTS[id];
  source||=fetch('/sol-stand/legal.html',{credentials:'same-origin'}).then(r=>{if(!r.ok)throw new Error('Не удалось загрузить документы. Проверьте подключение.');return r.text();}).then(t=>new DOMParser().parseFromString(t,'text/html')).catch(e=>{source=null;throw e;});
  const doc=await source,section=doc.getElementById(id);
  if(!section)return null;
  const copy=section.cloneNode(true);copy.querySelector('h1')?.remove();copy.querySelectorAll('script,iframe,object').forEach(x=>x.remove());
  return copy.innerHTML;
}
async function sectionHtml(id){
  const i=infoOf(id);if(!i)return textOf(id);
  if(i.url)return `${passport(i)}<p>Документ опубликован на сайте SÕL. Для просмотра нужен интернет.</p><a class="button primary" href="${i.url}" target="_blank" rel="noopener noreferrer">Открыть на сайте SÕL</a>`;
  const text=await textOf(id);
  if(i.status===SOON)return `${passport(i)}<p>Новая редакция еще не опубликована. Ее можно запросить у администратора студии.</p><button type="button" class="secondary" data-doc-ask="${id}">Подготовить запрос</button><div data-doc-draft></div>${text?`<details class="history doc-now"><summary>Редакция от 5 октября 2026 г.</summary>${text}</details>`:''}`;
  return passport(i)+(text??'');
}
// Запрос администратору только готовится: отправляет его сам человек.
document.addEventListener('click',async e=>{
  const b=e.target.closest?.('[data-doc-ask]'),copy=e.target.closest?.('[data-doc-copy]');
  if(b){const host=b.parentElement.querySelector('[data-doc-draft]');b.hidden=true;host.innerHTML=`<label class="doc-draft">Текст запроса<textarea rows="3">Пришлите, пожалуйста, документ «${esc(titleOf(b.dataset.docAsk))}».</textarea></label><button type="button" class="primary" data-doc-copy>Скопировать текст</button><p class="small muted" role="status">Сообщение не отправлено. Скопируйте текст и отправьте его администратору в чате.</p>`;host.querySelector('textarea').focus();}
  if(copy){const host=copy.closest('[data-doc-draft]'),area=host.querySelector('textarea');try{await navigator.clipboard.writeText(area.value);}catch{area.select();document.execCommand('copy');}host.querySelector('[role=status]').textContent='Текст скопирован. Вставьте его в чат с администратором.';}
});
const titleOf=id=>DOCS.find(d=>d[0]===id)?.[1]||'Документ';
// A page: «Документы → документ».
export async function legalPage(container,id){
  container.innerHTML=`<section class="page-heading"><div><h1>${esc(titleOf(id))}</h1></div></section><article class="legal-doc" id="legal-doc"><p role="status" class="muted">Загружаем документ…</p></article>`;
  try{const html=await sectionHtml(id);const box=$('#legal-doc');if(!box)return;box.innerHTML=html??'<p class="muted">Документ не найден.</p>';}
  catch(e){const box=$('#legal-doc');if(box)box.innerHTML=`<div class="error" role="alert">${esc(e.message)}</div>`;}
}
// A window over a form (sign-up, invitation): the entered data stays.
export async function openLegal(id){
  modal(titleOf(id),'<article class="legal-doc" id="legal-modal"><p role="status" class="muted">Загружаем документ…</p></article>',{wide:true});
  try{const html=await sectionHtml(id);const box=$('#legal-modal');if(box)box.innerHTML=html??'<p class="muted">Документ не найден.</p>';}
  catch(e){const box=$('#legal-modal');if(box)box.innerHTML=`<div class="error" role="alert">${esc(e.message)}</div>`;}
}
export function openLegalList(){
  modal('Документы',`<p class="muted">Правовая информация и условия аренды студии.</p><div class="doc-list">${DOCS.map(([id,t,i])=>`<button type="button" class="doc-row" data-doc="${id}"><span>${esc(t)}<small>${esc(i.status)}</small></span><span class="chev" aria-hidden="true">›</span></button>`).join('')}</div>`);
  document.querySelectorAll('[data-doc]').forEach(b=>b.onclick=()=>openLegal(b.dataset.doc));
}
// Any link to /sol-stand/legal.html in the app opens the document in place.
export function interceptLegalLinks(root=document){
  root.addEventListener('click',e=>{
    const a=e.target.closest?.('a[href^="/sol-stand/legal.html"]');if(!a||e.defaultPrevented||e.metaKey||e.ctrlKey)return;
    e.preventDefault();const id=a.getAttribute('href').split('#')[1]||'';
    if(id)openLegal(id);else openLegalList();
  });
}
