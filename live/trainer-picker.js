import {$$,esc,avatarHtml} from './ui.js';

// 21.10.2026 (дополнение №3): one way to choose a trainer everywhere in the
// staff screens — search by name or phone digits, the photo, «Анна · 1771»,
// the chosen trainer on its own row with «Изменить». The value is the
// trainer's id, so namesakes never get mixed up.
const SEARCH_ICON='<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><circle cx="11" cy="11" r="6.5"/><path d="m16 16 4 4"/></svg>';
export const trainerLabel=t=>`${t.name}${t.phone4?` · ${t.phone4}`:''}`;

export function trainerPicker(host,{trainers=[],value='',allowAll=false,allLabel='Все тренеры',extras=[],placeholder='Имя или 4 цифры телефона',onChange=()=>{}}={}){
  let current=value||'';
  host.classList.add('trainer-picker');
  host.innerHTML=`<div class="tp-picked" hidden></div><label class="search-field tp-search"><span class="sr-only">Поиск тренера</span>${SEARCH_ICON}<input type="search" placeholder="${esc(placeholder)}" autocomplete="off" enterkeyhint="search"></label><div class="tp-results" role="listbox"></div>`;
  const picked=host.querySelector('.tp-picked'),field=host.querySelector('.tp-search'),input=field.querySelector('input'),results=host.querySelector('.tp-results');
  const close=()=>{results.innerHTML='';};
  function draw(){
    const t=trainers.find(x=>x.id===current),extra=extras.find(x=>x.id===current);
    picked.hidden=!t&&!extra&&!(allowAll&&!current);field.hidden=Boolean(t||extra)||(allowAll&&!current&&!host.dataset.searching);
    picked.innerHTML=extra?`<span class="tp-chip"><strong>${esc(extra.label)}</strong></span><button type="button" class="text-button small tp-change">Изменить</button>`:t?`<span class="tp-chip">${avatarHtml(t.avatar,t.name,'ava-sm')}<strong>${esc(trainerLabel(t))}</strong></span><button type="button" class="text-button small tp-change">Изменить</button>`
      :allowAll&&!current?`<span class="tp-chip"><strong>${esc(allLabel)}</strong></span><button type="button" class="text-button small tp-change">Выбрать тренера</button>`:'';
    picked.querySelector('.tp-change')?.addEventListener('click',()=>{host.dataset.searching='1';picked.hidden=true;field.hidden=false;input.value='';search();input.focus();});
  }
  function search(){
    const q=input.value.trim().toLowerCase(),digits=q.replace(/\D/g,'');
    const list=trainers.filter(t=>!q||t.name.toLowerCase().includes(q)||(digits.length>=2&&String(t.phone||'').replace(/\D/g,'').includes(digits))).slice(0,8);
    results.innerHTML=`${allowAll?`<button type="button" class="tp-result" data-id="">${esc(allLabel)}</button>`:''}${list.map(t=>`<button type="button" class="tp-result" data-id="${esc(t.id)}">${avatarHtml(t.avatar,t.name,'ava-sm')}<span>${esc(trainerLabel(t))}</span></button>`).join('')}${list.length?'':'<p class="muted small">Никого не нашли.</p>'}${extras.map(x=>`<button type="button" class="tp-result tp-extra" data-id="${esc(x.id)}">${esc(x.label)}</button>`).join('')}`;
    $$('[data-id]',results).forEach(b=>b.onclick=()=>set(b.dataset.id,true));
  }
  function set(id,notify=false){current=id||'';delete host.dataset.searching;close();draw();if(notify)onChange(current);}
  input.addEventListener('input',search);input.addEventListener('focus',()=>{search();
    // The keyboard takes the lower half of a phone: lift the field so the list stays visible.
    setTimeout(()=>field.scrollIntoView({block:'start',behavior:'smooth'}),250);});
  draw();
  return {get value(){return current;},set,focus:()=>{host.dataset.searching='1';draw();field.hidden=false;picked.hidden=true;input.focus();search();},update(list){trainers=list;draw();}};
}
