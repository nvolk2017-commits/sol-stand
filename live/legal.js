import {$,esc,modal} from './ui.js';

// 08.10.2026: documents open inside the app. A new window (target=_blank)
// inside the installed iPhone app shows a white screen.
export const DOCS=[['agreement','Пользовательское соглашение'],['offer','Публичная оферта'],['booking-rules','Правила бронирования'],['privacy','Политика конфиденциальности'],['consent','Согласие на обработку персональных данных']];
let source=null;
async function sectionHtml(id){
  source||=fetch('/sol-stand/legal.html',{credentials:'same-origin'}).then(r=>{if(!r.ok)throw new Error('Не удалось загрузить документы. Проверьте подключение.');return r.text();}).then(t=>new DOMParser().parseFromString(t,'text/html')).catch(e=>{source=null;throw e;});
  const doc=await source,section=doc.getElementById(id);
  if(!section)return null;
  const copy=section.cloneNode(true);copy.querySelector('h1')?.remove();copy.querySelectorAll('script,iframe,object').forEach(x=>x.remove());
  return copy.innerHTML;
}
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
  modal('Документы',`<p class="muted">Правовая информация и условия аренды студии.</p><div class="doc-list">${DOCS.map(([id,t])=>`<button type="button" class="doc-row" data-doc="${id}"><span>${esc(t)}</span><span class="chev" aria-hidden="true">›</span></button>`).join('')}</div>`);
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
