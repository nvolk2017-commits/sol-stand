import {api,scoped} from './api.js';
import {$,$$,esc,modal,closeModal,toast,errorBox,clearError,busy,option} from './ui.js';

// ТЗ 03.11.2026: «Шаблоны» of a trainer and «Шаблоны ответов» of the studio.
export function createTemplates(ctx){
  let generation=0;const guard=()=>{const g=++generation;return ()=>g===generation;};
  const copy=async text=>{try{await navigator.clipboard.writeText(text);toast('Текст скопирован.');}catch{toast('Не удалось скопировать: разрешите доступ к буферу обмена.');}};
  function mountList(container,{title,base,team}){
    const alive=guard();let data={templates:[],categories:[],canAddCategory:false},query='',category='';
    container.innerHTML=`<section class="page-heading"><div><h1>${esc(title)}</h1></div></section><div class="tpl-tools"><label class="search-field"><span class="sr-only">Поиск</span><input type="search" id="tpl-q" placeholder="Поиск по названию и тексту"></label>${team?'<select id="tpl-cat" aria-label="Категория"></select>':''}<button class="primary" type="button" id="tpl-add">+ Добавить шаблон</button></div><div id="tpl-list"><p role="status">Загружаем…</p></div>`;
    const paint=()=>{const box=$('#tpl-list');if(!box)return;const q=query.toLowerCase(),list=data.templates.filter(t=>(!q||t.title.toLowerCase().includes(q)||t.body.toLowerCase().includes(q))&&(!category||t.categoryId===category));
      box.innerHTML=list.length?`<ul class="tpl-rows">${list.map(t=>`<li><button type="button" class="tpl-row" data-open="${esc(t.id)}"><strong>${esc(t.title)}</strong><span class="small muted">${t.categoryName?`${esc(t.categoryName)} · `:''}${esc(t.body.slice(0,90))}</span></button><button type="button" class="secondary small" data-copy="${esc(t.id)}">Копировать</button></li>`).join('')}</ul>`:`<div class="empty-state small-empty"><h3>${data.templates.length?'Ничего не нашли':'Шаблонов пока нет'}</h3></div>`;
      $$('[data-open]',box).forEach(b=>b.onclick=()=>view(data.templates.find(t=>t.id===b.dataset.open)));$$('[data-copy]',box).forEach(b=>b.onclick=()=>copy(data.templates.find(t=>t.id===b.dataset.copy).body));};
    const load=async()=>{try{data={...data,...await api(scoped(base))};if(!alive())return;const c=$('#tpl-cat');if(c)c.innerHTML=option('','Все категории',!category)+data.categories.map(x=>option(x.id,x.name,x.id===category)).join('');paint();}catch(e){if(alive())$('#tpl-list').innerHTML=`<div class="error" role="alert">${esc(e.message)}</div>`;}};
    $('#tpl-q').oninput=e=>{query=e.target.value.trim();paint();};if(team)$('#tpl-cat').onchange=e=>{category=e.target.value;paint();};$('#tpl-add').onclick=()=>form(null);
    function view(t){const canEdit=!team||t.canEdit;
      modal(t.title,`${t.categoryName?`<p class="small muted">${esc(t.categoryName)}</p>`:''}<div class="tpl-body">${esc(t.body)}</div>${team?`<p class="small muted">Автор: ${esc(t.authorName)}${t.protected?' · защищён владельцем':''}</p>`:''}<div class="dialog-footer"><button class="primary" type="button" id="tpl-copy">Копировать</button>${canEdit?'<button class="secondary" type="button" id="tpl-edit">Изменить</button><button class="secondary danger" type="button" id="tpl-del">Удалить</button>':''}</div>`);
      $('#tpl-copy').onclick=()=>copy(t.body);$('#tpl-edit')?.addEventListener('click',()=>form(t));
      $('#tpl-del')?.addEventListener('click',()=>{modal('Удалить шаблон?',`<p>«${esc(t.title)}» будет удалён.</p><div class="dialog-footer"><button class="secondary" type="button" id="tpl-no">Отмена</button><button class="primary danger-fill" type="button" id="tpl-yes">Удалить</button></div>`);$('#tpl-no').onclick=()=>view(t);$('#tpl-yes').onclick=async()=>{try{await api(scoped(`${base}/${t.id}`),{method:'DELETE'});closeModal();toast('Шаблон удалён.');load();}catch(e){toast(e.message);}};});}
    function form(t){
      modal(t?'Изменить шаблон':'Новый шаблон',`<form id="tpl-form" class="compact-form"><label>Название шаблона<input name="title" required maxlength="200" value="${esc(t?.title||'')}"></label>${team?`<label>Категория<select name="categoryId">${option('','Без категории',!t?.categoryId)}${data.categories.map(c=>option(c.id,c.name,c.id===t?.categoryId)).join('')}</select></label>${data.canAddCategory?'<button type="button" class="text-button small" id="tpl-new-cat">+ Новая категория</button>':''}`:''}<label>Текст шаблона<textarea name="body" required maxlength="20000" rows="10">${esc(t?.body||'')}</textarea></label><div class="error" id="tpl-error" hidden></div><div class="dialog-footer"><button type="button" class="secondary" id="tpl-cancel">Отмена</button><button class="primary" type="submit">Сохранить шаблон</button></div></form>`);
      const f=$('#tpl-form');$('#tpl-cancel').onclick=closeModal;
      $('#tpl-new-cat')?.addEventListener('click',()=>{const box=document.createElement('div');box.className='tpl-cat-new';box.innerHTML='<input aria-label="Название категории" maxlength="80" placeholder="Название категории"><button type="button" class="secondary small">Добавить</button>';$('#tpl-new-cat').replaceWith(box);
        box.querySelector('button').onclick=async()=>{const name=box.querySelector('input').value.trim();if(!name)return;try{const r=await api(scoped('/reply-template-categories'),{method:'POST',body:{name}});data.categories.push(r.category);f.elements.categoryId.insertAdjacentHTML('beforeend',option(r.category.id,r.category.name,true));f.elements.categoryId.value=r.category.id;box.remove();}catch(e){errorBox($('#tpl-error'),e);}};});
      f.onsubmit=async e=>{e.preventDefault();if(f.getAttribute('aria-busy')==='true')return;busy(f,true);clearError($('#tpl-error'));
        const body={title:f.elements.title.value.trim(),body:f.elements.body.value,...(team?{categoryId:f.elements.categoryId.value||null}:{})};
        try{await api(scoped(t?`${base}/${t.id}`:base),{method:t?'PUT':'POST',body});closeModal();toast('Шаблон сохранён.');load();}catch(error){errorBox($('#tpl-error'),error);}finally{if(f.isConnected)busy(f,false);}};
    }
    load();
  }
  return {mine:c=>mountList(c,{title:'Шаблоны',base:'/my-templates',team:false}),team:c=>mountList(c,{title:'Шаблоны ответов',base:'/reply-templates',team:true})};
}
