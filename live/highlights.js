import {api,scoped} from './api.js';
import {$,$$,esc,modal,closeModal,toast,errorBox,clearError,busy,plural} from './ui.js';
import {back,flow,arrow,CROSS,loading,failed,nothing} from './maket.js';

// ТЗ 25.12.2026, раздел 3: «Новости студии» — лента и просмотр у тренера и клиента, управление у администратора и владельца.
const ASSETS='/sol-stand/assets/maket/',CSS='/sol-stand/live/highlights.css',SECONDS=9,NOTICE_SECONDS=15;
// Адреса из базы приводятся к папке приложения (на стенде она другая).
const pic=v=>v?String(v).replace(/^\/assets\/maket\//,()=>ASSETS):'';
// Куда может вести история: только разделы приложения.
const PLACES=[['','Без ссылки'],['#/profile?tab=residency','Резидентство'],['#/rooms','Залы и цены'],['#/rooms/MAT_1','Зал МАТ 1'],['#/rooms/MAT_2','Зал МАТ 2'],['#/rooms/REFORMER_1','Зал REFORMER 1'],['#/rooms/SPLIT_REFORMER','Зал SPLIT REFORMER'],['#/calendar','Календарь'],['#/subscriptions','Абонементы'],['#/profile?tab=luchi','Мои лучи'],['#/messages','Чат'],['#/profile?tab=clients','Клиенты']];
const placeName=link=>PLACES.find(p=>p[0]===link)?.[1]||'Раздел приложения';
const story=n=>`${n} ${plural(n,'история','истории','историй')}`;
function styles(){if(document.getElementById('hl-css'))return;const l=document.createElement('link');l.id='hl-css';l.rel='stylesheet';l.href=CSS;document.head.append(l);}

// ---- Просмотр ----
// play — список {id,title,load()}; каждая подборка идёт до конца, затем открывается следующая.
let viewer=null;
function play(list,index,{onSeen=()=>{},onEnd=null,onClose=()=>{},links=true,follow}){
  styles();viewer?.close();
  const d=document.createElement('dialog');d.className='viewer hl-viewer';d.setAttribute('aria-label','Новости студии');document.body.append(d);viewer=d;
  let at=index,n=0,stories=[],run=null,turn=0,x0=null,swiped=false;
  const stop=()=>{run?.cancel();run=null;},shut=()=>d.close();
  const closeButton=`<button type="button" class="close" data-x aria-label="Закрыть">${CROSS}</button>`;
  d.addEventListener('close',()=>{stop();document.removeEventListener('visibilitychange',hold);d.remove();if(viewer===d)viewer=null;onClose();});
  const hold=()=>{if(document.hidden)run?.pause();else run?.play();};document.addEventListener('visibilitychange',hold);
  async function open(i,last=false){
    if(i<0){show(0);return;}
    if(i>=list.length){shut();return;}
    at=i;stop();const mine=++turn;d.innerHTML=`<div class="hl-wait" role="status">Загружаем…</div>${closeButton}`;
    try{stories=(await list[i].load()).stories;}
    catch(e){if(mine!==turn)return;d.innerHTML=`<div class="hl-wait" role="alert"><p>${e.status===404?'История недоступна':esc(e.message)}</p>${e.status===404?'':'<button type="button" data-again>Повторить</button>'}</div>${closeButton}`;d.querySelector('[data-again]')?.addEventListener('click',()=>open(i,last));return;}
    if(mine!==turn||!d.isConnected)return;
    n=last?stories.length-1:0;show(n);
  }
  function show(i){
    if(i<0){if(at>0)open(at-1,true);else show(0);return;}
    if(i>=stories.length){if(onEnd){onEnd();shut();return;}open(at+1);return;}
    stop();n=i;const s=stories[i],link=links&&s.link?s.link:null;
    d.innerHTML=`<img alt="${s.notice?'Восклицательный знак на бордовом матовом стекле':''}"${s.notice?' class="storyNotice"':''} src="${esc(pic(s.image))}">${s.notice||!(s.title||s.body)?'':`<div class="copy${link?' has-link':''}">${s.title?`<h2>${esc(s.title)}</h2>`:''}${s.body?`<p>${esc(s.body)}</p>`:''}</div>`}
      <div class="track" aria-hidden="true">${stories.map((_,j)=>`<i><b style="width:${j<i?100:0}%"></b></i>`).join('')}</div>
      <button type="button" class="zone" data-prev aria-label="Назад"></button><button type="button" class="zone next" data-next aria-label="Далее"></button>${closeButton}
      ${link?`<button type="button" class="hallcaption resLink" data-link><span><b>${esc(s.notice?s.title||placeName(link):s.linkLabel||placeName(link))}</b><small>${esc(s.notice?s.linkLabel||'Перейти в раздел':'Перейти в раздел')}</small></span><i>${arrow()}</i></button>`:''}<span class="sr-only" role="status">${esc(s.title||list[at].title)}, история ${i+1} из ${stories.length}</span>`;
    run=d.querySelectorAll('.track b')[i].animate([{width:'0%'},{width:'100%'}],{duration:(s.notice?NOTICE_SECONDS:SECONDS)*1000,fill:'forwards'});
    run.onfinish=()=>show(n+1);if(document.hidden)run.pause();
    onSeen(list[at],s);
  }
  d.addEventListener('click',e=>{const t=e.target.closest?.('button');if(!t){if(e.target===d&&!swiped){const r=d.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)shut();}return;}
    if(t.dataset.x!==undefined)shut();else if(swiped)swiped=false;else if(t.dataset.prev!==undefined)show(n-1);else if(t.dataset.next!==undefined)show(n+1);
    else if(t.dataset.link!==undefined){const to=stories[n].link;shut();follow(to);}});
  d.addEventListener('keydown',e=>{if(e.key==='ArrowRight'){e.preventDefault();show(n+1);}else if(e.key==='ArrowLeft'){e.preventDefault();show(n-1);}});
  d.addEventListener('touchstart',e=>{x0=e.touches[0].clientX;swiped=false;},{passive:true});
  d.addEventListener('touchend',e=>{if(x0===null||!stories.length)return;const dx=e.changedTouches[0].clientX-x0;x0=null;if(Math.abs(dx)>45){e.preventDefault();show(n+(dx<0?1:-1));}},{passive:false});
  d.showModal();open(index);
}

// ---- Картинки: JPEG прямо в запросе ----
async function toJpeg(source,w,h,limit){
  const bmp=await createImageBitmap(source,source instanceof File?{imageOrientation:'from-image'}:{}).catch(()=>{throw new Error('Не удалось открыть фото. Выберите JPEG или PNG.');});
  const k=Math.max(w/bmp.width,h/bmp.height),scale=Math.min(1,1/k),c=document.createElement('canvas');c.width=Math.round(w*scale);c.height=Math.round(h*scale);
  const g=c.getContext('2d'),z=k*scale;g.fillStyle='#f3f3f0';g.fillRect(0,0,c.width,c.height);g.drawImage(bmp,(c.width-bmp.width*z)/2,(c.height-bmp.height*z)/2,bmp.width*z,bmp.height*z);
  for(const q of [.86,.75,.62,.5,.38]){const url=c.toDataURL('image/jpeg',q);if(url.length<=limit)return url;}
  throw new Error('Фото слишком большое. Выберите другое.');
}
const storyImage=f=>toJpeg(f,1080,1920,880000);
const coverImage=f=>toJpeg(f,320,320,190000);
async function coverFrom(src){const i=new Image();i.src=pic(src);await i.decode();return toJpeg(i,320,320,190000);}

export function createHighlights(ctx){
  const zone=ctx.config?.studio?.timezone||ctx.studio?.timezone||'Europe/Moscow',staff=!!ctx.config?.capabilities?.manageAll,client=!!ctx.clientMode;
  const url=(id='',rest='')=>scoped(`/highlights${id?`/${encodeURIComponent(id)}`:''}${rest}`);
  const when=iso=>new Intl.DateTimeFormat('ru-RU',{day:'numeric',month:'long',hour:'2-digit',minute:'2-digit',timeZone:zone}).format(new Date(iso));
  const load=id=>api(url(id)).then(r=>r.collection);
  const follow=to=>{location.hash=to;};
  const seen=(c,s)=>{if(s.read)return;s.read=true;api(url(c.id,'/seen'),{method:'POST',body:{storyId:s.id}}).catch(()=>{});};
  styles();

  function watch(list,id,onClose){
    const i=list.findIndex(x=>x.id===id),items=(i<0?[{id,title:'Новости студии'}]:list).map(x=>({id:x.id,title:x.title,load:()=>load(x.id)}));
    play(items,Math.max(0,i),{onSeen:seen,links:!client,follow,onClose});
  }
  const getList=async()=>(await api(url())).collections;
  // Ссылка на снятую историю показывает «История недоступна».
  const open=async(id,done=()=>{})=>{let list=[];try{list=await getList();}catch{/* просмотрщик покажет ошибку сам */}watch(list,id,done);};

  // ---- Лента на главной ----
  async function strip(host,head){
    if(!host)return;let list;try{list=await getList();}catch{return;}
    if(!host.isConnected)return;host.hidden=!list.length;if(head)head.hidden=!list.length;const x=host.scrollLeft;
    host.innerHTML=list.map(c=>`<button type="button" data-hl="${esc(c.id)}" class="${c.notice?'resPin':''}${c.read?' read':''}" aria-label="${esc(c.title)}${c.read?', просмотрено':''}"><span><img src="${esc(pic(c.cover))}" alt=""></span>${esc(c.title)}</button>`).join('');host.scrollLeft=x;
    $$('[data-hl]',host).forEach(b=>b.onclick=()=>watch(list,b.dataset.hl,()=>strip(host,head)));
  }

  // ---- «Все» ----
  async function allNews(main,openId){
    const draw=async()=>{
      let list;try{list=await getList();}catch(e){$('#hl-list',main).innerHTML=failed(e,'hl-again');$('#hl-again').onclick=draw;return;}
      const box=$('#hl-list',main);if(!box)return;
      box.innerHTML=list.length?`<div class="icebox hl-rows">${list.map(c=>`<button type="button" class="hl-row${c.read?' read':''}" data-hl="${esc(c.id)}"><span class="hl-ring"><img src="${esc(pic(c.cover))}" alt=""></span><span><b>${esc(c.title)}</b><small>${story(c.count)}${c.read?' · просмотрено':''}</small></span>${arrow()}</button>`).join('')}</div>`:nothing('Новостей пока нет','Когда студия опубликует новости, они появятся здесь.','','');
      $$('[data-hl]',box).forEach(b=>b.onclick=()=>watch(list,b.dataset.hl,draw));
    };
    main.innerHTML=flow(`${back('Новости студии','home')}<div id="hl-list">${loading()}</div>`);await draw();if(openId)open(openId,draw);
  }

  // ---- Управление ----
  const state=c=>c.published?c.changed?['Есть неопубликованные правки','is-wait']:['Опубликовано','is-on']:['Черновик',''];
  const cover=(c,cls='')=>`<span class="hl-ring ${cls}">${c.cover?`<img src="${esc(pic(c.cover))}" alt="">`:'<i aria-hidden="true">+</i>'}</span>`;
  const move=(i,n,what)=>`<span class="hl-move"><button type="button" class="icon-button" data-up="${i}" aria-label="${what}: выше"${i?'':' disabled'}>${arrow()}</button><button type="button" class="icon-button" data-down="${i}" aria-label="${what}: ниже"${i<n-1?'':' disabled'}>${arrow()}</button></span>`;
  const swapped=(ids,i,by)=>{const r=[...ids];[r[i],r[i+by]]=[r[i+by],r[i]];return r;};
  const manageLoad=id=>api(url(id,'?manage=1')).then(r=>r.collection);
  async function manage(main){
    main.innerHTML=`<div class="hl-admin"><section class="page-heading"><div><h1>Новости студии</h1><p class="muted">Подборки видят тренеры и клиенты на главной. Черновики видны только здесь.</p></div><button type="button" class="primary" id="hl-new">Новая подборка</button></section><div id="hl-list"><p role="status" class="muted">Загружаем…</p></div></div>`;
    $('#hl-new').onclick=()=>titleForm(null,c=>ctx.navigate(`highlights?edit=${c.id}`));
    const box=$('#hl-list',main);let list;
    const draw=async()=>{
      try{list=(await api(scoped('/highlights?manage=1'))).collections;}catch(e){box.innerHTML=`<div class="error" role="alert">${esc(e.message)}</div><button type="button" class="secondary" id="hl-again">Повторить</button>`;$('#hl-again').onclick=draw;return;}
      if(!box.isConnected)return;
      box.innerHTML=list.length?`<ul class="card hl-cards">${list.map((c,i)=>{const [t,cls]=state(c);return `<li><a class="hl-card" href="#/highlights?edit=${esc(c.id)}">${cover(c)}<span><strong>${esc(c.title)}</strong><span class="small muted">${c.stories.length?story(c.stories.length):'Без историй — скрыта'} · ${esc(c.editor)}, ${esc(when(c.updatedAt))}</span><span class="hl-state ${cls}">${t}</span></span></a>${move(i,list.length,c.title)}</li>`;}).join('')}</ul>`
        :'<div class="card empty-state"><h2>Подборок пока нет</h2><p class="muted">Создайте первую: название, обложка и хотя бы одна история.</p></div>';
      wireMove(box,list.map(c=>c.id),ids=>api(scoped('/highlights/order'),{method:'PUT',body:{ids}}),draw);
    };
    await draw();
  }
  function wireMove(root,ids,save,done){
    const go=async(i,by)=>{$$('[data-up],[data-down]',root).forEach(b=>b.disabled=true);try{await save(swapped(ids,i,by));}catch(e){toast(e.message);}await done();const b=$(`[data-${by<0?'up':'down'}="${i+by}"]`,root);(b&&!b.disabled?b:$(`[data-${by<0?'down':'up'}="${i+by}"]`,root))?.focus();};
    $$('[data-up]',root).forEach(b=>b.onclick=()=>go(Number(b.dataset.up),-1));$$('[data-down]',root).forEach(b=>b.onclick=()=>go(Number(b.dataset.down),1));
  }
  // Форма в окне: ошибка остаётся рядом, введённое не пропадает.
  function form(title,fields,submitText,submit,after){
    modal(title,`<form id="hl-form" class="hl-form">${fields}<div id="hl-error" class="error" hidden></div><div class="dialog-footer"><button type="button" class="secondary" id="hl-no">Отмена</button><button class="primary">${submitText}</button></div></form>`);
    const f=$('#hl-form');$('#hl-no').onclick=closeModal;after?.(f);
    f.onsubmit=async e=>{e.preventDefault();if(f.getAttribute('aria-busy')==='true')return;busy(f,true);clearError($('#hl-error'));try{await submit(f);closeModal();}catch(error){errorBox($('#hl-error'),error);}finally{if(f.isConnected)busy(f,false);}};
  }
  const confirmed=(title,text,button,work)=>form(title,`<p>${text}</p>`,button,work);
  const titleForm=(c,done)=>form(c?'Название подборки':'Новая подборка',`<label>Название<input name="title" required maxlength="40" value="${esc(c?.title||'')}" placeholder="Например, Новые диски"></label><p class="small muted">Под круглой обложкой видно около 12 знаков.</p>`,c?'Сохранить':'Создать',async f=>{
    const r=await api(url(c?.id),{method:c?'PATCH':'POST',body:{title:f.elements.title.value}});done(r.collection);});

  function storyForm(c,s,done){
    let image=s?.image||null;
    form(s?'История':'Новая история',`<div class="hl-photo"><span class="hl-frame" id="hl-frame">${image?`<img src="${esc(pic(image))}" alt="">`:'<span>Фото 9:16</span>'}</span><label class="button secondary hl-file"><span id="hl-file-text">${image?'Заменить фото':'Выбрать фото'}</span><input type="file" accept="image/*" id="hl-file" class="sr-only"></label></div>
      <label>Заголовок<input name="title" maxlength="80" value="${esc(s?.title||'')}"></label><label>Текст<textarea name="body" maxlength="600" rows="4">${esc(s?.body||'')}</textarea></label>
      <label>Ссылка внутри приложения<select name="link">${[...PLACES,...(s?.link&&!PLACES.some(p=>p[0]===s.link)?[[s.link,s.link]]:[])].map(([v,t])=>`<option value="${esc(v)}"${(s?.link||'')===v?' selected':''}>${esc(t)}</option>`).join('')}</select></label>
      <label id="hl-label-row"${s?.link?'':' hidden'}>Подпись ссылки<input name="linkLabel" maxlength="60" value="${esc(s?.linkLabel||'')}" placeholder="Название раздела"></label>`,s?'Сохранить':'Добавить',async f=>{
      if(!image)throw new Error('Выберите фото истории.');
      const link=f.elements.link.value||null,body={title:f.elements.title.value,body:f.elements.body.value,link,linkLabel:link&&f.elements.linkLabel.value.trim()||null};if(!s||image!==s.image)body.image=image;
      let r=await api(url(c.id,`/stories${s?`/${s.id}`:''}`),{method:s?'PATCH':'POST',body});
      // Без своей обложки подборка берёт её из первой истории.
      if(!r.collection.cover)r=await api(url(c.id),{method:'PATCH',body:{cover:await coverFrom(image)}});
      done(r.collection);
    },f=>{f.elements.link.onchange=e=>{$('#hl-label-row').hidden=!e.target.value;};
      $('#hl-file').onchange=async e=>{const file=e.target.files[0];if(!file)return;clearError($('#hl-error'));try{image=await storyImage(file);$('#hl-frame').innerHTML=`<img src="${image}" alt="">`;$('#hl-file-text').textContent='Заменить фото';}catch(error){errorBox($('#hl-error'),error);}};});
  }

  async function editor(main,id){
    main.innerHTML='<p role="status" class="muted">Загружаем…</p>';let c;
    try{c=await manageLoad(id);}catch(e){main.innerHTML=`<div class="hl-admin"><div class="error" role="alert">${esc(e.message)}</div><a class="button secondary" href="#/highlights">К подборкам</a></div>`;return;}
    const act=async(button,work)=>{const list=$$('button',main);list.forEach(b=>b.disabled=true);try{const r=await work();if(r)c=r;}catch(e){toast(e.message);}if(main.isConnected&&ctx.view==='highlights')draw();};
    const set=x=>{c=x;draw();};
    function draw(){
      const [t,cls]=state(c),n=c.stories.length,ready=n>0&&c.previewed&&(!c.published||c.changed);
      const hint=!n?'Добавьте историю. Пустая подборка скрыта от тренеров.':c.published&&!c.changed?`Опубликовано ${when(c.publishedAt)}, ${esc(c.publisher)}. Тренеры видят эту версию.`:c.previewed?'Предпросмотр пройден — можно публиковать.':'Посмотрите подборку до конца, тогда ее можно будет опубликовать.';
      main.innerHTML=`<div class="hl-admin"><section class="page-heading"><div class="title-row"><button type="button" class="back-btn" data-back="highlights" aria-label="К подборкам">${arrow(true)}</button><h1>${esc(c.title)}</h1></div><span class="hl-state ${cls}">${t}</span></section>
        <section class="card hl-head">${cover(c,'is-big')}<div><div class="hl-btns"><button type="button" class="secondary" id="hl-title">Переименовать</button><label class="button secondary hl-file">Обложка<input type="file" accept="image/*" id="hl-cover" class="sr-only"></label></div><p class="small muted">Создано: ${esc(c.author)}, ${esc(when(c.createdAt))}<br>Изменено: ${esc(c.editor)}, ${esc(when(c.updatedAt))}</p></div></section>
        <section class="card"><div class="section-head"><h2>Истории</h2><button type="button" class="secondary" id="hl-add">Добавить историю</button></div>${n?`<ol class="hl-stories">${c.stories.map((s,i)=>`<li><button type="button" class="hl-frame" data-edit="${esc(s.id)}" aria-label="Изменить: ${esc(s.title||`история ${i+1}`)}"><img src="${esc(pic(s.image))}" alt=""></button><div><strong>${esc(s.title||'Без заголовка')}</strong>${s.body?`<span class="small muted hl-clip">${esc(s.body)}</span>`:''}<span class="small muted">${s.link?`Ведет в «${esc(placeName(s.link))}» · `:''}${esc(s.author)}, ${esc(when(s.at))}</span><span class="hl-btns"><button type="button" class="text-button" data-edit="${esc(s.id)}">Изменить</button><button type="button" class="text-button danger-text" data-del="${esc(s.id)}">Удалить</button></span></div>${move(i,n,s.title||`История ${i+1}`)}</li>`).join('')}</ol>`:'<p class="muted">Историй пока нет.</p>'}</section>
        <section class="card hl-publish"><p>${hint}</p><div class="hl-btns"><button type="button" class="secondary" id="hl-preview"${n?'':' disabled'}>Предпросмотр</button><button type="button" class="primary" id="hl-publish"${ready?'':' disabled'}>${c.published?'Опубликовать правки':'Опубликовать'}</button></div>
        <div class="hl-btns hl-last">${c.published?'<button type="button" class="text-button" id="hl-hide">Снять с публикации</button>':''}<button type="button" class="text-button danger-text" id="hl-remove">Удалить подборку</button></div></section></div>`;
      $('#hl-title').onclick=()=>titleForm(c,set);$('#hl-add').onclick=()=>storyForm(c,null,set);
      $('#hl-cover').onchange=e=>{const f=e.target.files[0];if(f)act(null,async()=>(await api(url(c.id),{method:'PATCH',body:{cover:await coverImage(f)}})).collection);};
      $$('[data-edit]',main).forEach(b=>b.onclick=()=>storyForm(c,c.stories.find(s=>s.id===b.dataset.edit),set));
      $$('[data-del]',main).forEach(b=>b.onclick=()=>{const s=c.stories.find(x=>x.id===b.dataset.del);confirmed('Удалить историю?',`«${esc(s.title||'Без заголовка')}» исчезнет у тренеров сразу.${n>1?' Остальные истории подборки останутся.':' Это последняя история — подборка будет скрыта.'}`,'Удалить',async()=>{set((await api(url(c.id,`/stories/${s.id}`),{method:'DELETE'})).collection);toast('История удалена.');});});
      wireMove($('.hl-stories',main)||main,c.stories.map(s=>s.id),async ids=>{c=(await api(url(c.id,'/stories/order'),{method:'PUT',body:{ids}})).collection;},async()=>draw());
      $('#hl-preview').onclick=()=>{let passed=false;const revision=c.revision,full={id:c.id,title:c.title,load:async()=>({stories:c.stories})};
        play([full],0,{onSeen:(_,s)=>{if(!passed&&s.id===c.stories.at(-1).id){passed=true;api(url(c.id,'/preview'),{method:'POST',body:{revision}}).then(r=>set(r.collection)).catch(e=>toast(e.message));}},onEnd:()=>{},follow:to=>toast(`Ссылка откроет «${placeName(to)}».`)});};
      $('#hl-publish').onclick=()=>act(null,async()=>{const r=await api(url(c.id,'/publish'),{method:'POST',body:{}});toast('Опубликовано. Тренеры увидят подборку на главной.');return r.collection;});
      $('#hl-hide')?.addEventListener('click',()=>confirmed('Снять с публикации?',`Тренеры перестанут видеть «${esc(c.title)}», ссылка на нее не откроется. Истории останутся в черновике.`,'Снять',async()=>set((await api(url(c.id,'/unpublish'),{method:'POST',body:{}})).collection)));
      $('#hl-remove').onclick=()=>confirmed('Удалить подборку?',`«${esc(c.title)}» и все ее истории (${n}) будут удалены. Вернуть их нельзя.`,'Удалить подборку',async()=>{await api(url(c.id),{method:'DELETE'});toast('Подборка удалена.');ctx.navigate('highlights');});
    }
    draw();
  }
  const page=main=>{const q=ctx.routeQuery;return staff?q?.get('edit')?editor(main,q.get('edit')):manage(main):allNews(main,q?.get('open'));};
  return {page,strip,open};
}
