import {api,scoped,uploadJpeg} from './api.js';
import {$,$$,esc,toast,modal,closeModal,errorBox,clearError,busy,fullDate,time,plural,avatarHtml,money} from './ui.js';
import {screen,box,row,arrow,person,medallion,loading,failed,nothing,dockIcon,fold,icon,CROSS} from './maket.js';

// Stage 10: a trainer's clients — personal link, list, requests, and who
// comes to a rental (at most the booking's client count).
export function createTrainerClients(ctx){
  const zone=ctx.config.studio.timezone;
  const clientsWord=n=>n%10===1&&n%100!==11?'клиент':[2,3,4].includes(n%10)&&![12,13,14].includes(n%100)?'клиента':'клиентов';

  // 12.10.2026: «Мои клиенты» — search, «Пригласить клиента» (the link in a
  // small window, never on the page), requests, the list with photos; a client
  // opens on their card. «Анкета для клиентов» is its own subsection.
  let cache=null;
  async function page(container){
    const html=`<input type="search" id="client-search" aria-label="Поиск по имени или телефону" placeholder="Поиск по имени или телефону" autocomplete="off" enterkeyhint="search"><button type="button" class="cta primarySOL" id="invite-client">Пригласить клиента</button><div id="trainer-clients">${loading()}</div>${box(row('id','Анкета для клиентов','#/preview','Как вас видят в каталоге тренеров'))}`;
    container.innerHTML=container.dataset.tab?html:screen('Клиенты',html);
    $('#invite-client').onclick=()=>invite(container);
    const host=$('#trainer-clients');let r;
    try{r=cache=await api(scoped('/clients'));}catch(e){if(host.isConnected){host.innerHTML=failed(e);$('#mk-retry').onclick=()=>page(container);}return;}
    if(!host.isConnected)return;
    const contact=c=>[c.phone,c.phone?'':c.email].filter(Boolean).join(' · '),visits=c=>c.sessionCount??c.visits??c.sessions;
    const line=c=>`<a class="solRow client-row" href="#/clients/${esc(c.id)}" data-search="${esc(`${c.name} ${c.phone||''} ${(c.phone||'').replace(/\D/g,'')}`.toLowerCase())}">${medallion(c.name,c.avatar)}<span>${esc(c.name)}<small>${[Number.isInteger(visits(c))?`${visits(c)} ${plural(visits(c),'занятие','занятия','занятий')}`:'',esc(contact(c))].filter(Boolean).join(' · ')}</small></span>${arrow()}</a>`;
    host.innerHTML=`${r.requests.length?box(`<h3>Заявки · ${r.requests.length}</h3>${r.requests.map(c=>`<div class="mk-request"><div class="solRow">${medallion(c.name,c.avatar)}<span>${esc(c.name)}<small>${esc(contact(c))}</small></span></div><div class="mk-two"><button class="cta" type="button" data-decide="accept" data-client="${esc(c.id)}">Принять</button><button class="sbutton" type="button" data-decide="decline" data-client="${esc(c.id)}">Отклонить</button></div></div>`).join('')}`):''}
      ${r.clients.length?box(`${r.clients.map(line).join('')}<p id="client-none" hidden>Никого не нашли</p>`):nothing('Клиентов пока нет','Нажмите «Пригласить клиента» и отправьте ссылку. Клиент зарегистрируется по ней и появится здесь.','',dockIcon('user'))}`;
    const search=$('#client-search');
    search.oninput=()=>{const q=search.value.trim().toLowerCase(),d=/\d/.test(q)?q.replace(/\D/g,''):'';let shown=0;$$('.client-row',host).forEach(a=>{const ok=!q||a.dataset.search.includes(q)||(d&&a.dataset.search.includes(d));a.hidden=!ok;if(ok)shown++;});const none=$('#client-none');if(none)none.hidden=!q||shown>0;};
    $$('[data-decide]',host).forEach(b=>b.onclick=()=>decide(b.dataset.client,b.dataset.decide,()=>page(container)));
  }
  async function decide(clientId,action,done){
    const go=async()=>{try{await api(scoped(`/clients/${clientId}/decision`),{method:'POST',body:{action}});closeModal();toast({accept:'Клиент добавлен.',decline:'Заявка отклонена.',remove:'Клиент убран из списка.'}[action]);done();}catch(e){toast(e.message);}};
    if(action!=='remove')return go();
    modal('Убрать клиента?','<p>Клиент исчезнет из вашего списка и с ваших будущих занятий. Прошедшие занятия останутся в его истории.</p><div class="dialog-footer"><button class="secondary" type="button" id="remove-cancel">Отмена</button><button class="primary danger-fill" type="button" id="remove-go">Убрать</button></div>');
    $('#remove-cancel').onclick=closeModal;$('#remove-go').onclick=go;
  }
  // The personal link in a compact window: copy, share, change.
  async function invite(container){
    let r=cache;
    modal('Пригласить клиента','<div class="invite-box"><p class="muted">Отправьте клиенту вашу личную ссылку. По ней он зарегистрируется и сразу попадет в ваш список.</p><div id="invite-body"><p role="status">Готовим ссылку…</p></div><div id="invite-error" class="error" hidden></div></div>');
    try{if(!r)r=cache=await api(scoped('/clients'));}catch(e){errorBox($('#invite-error'),e);return;}
    const draw=()=>{const body=$('#invite-body');if(!body)return;
      body.innerHTML=`<div class="invite-actions"><button class="primary" type="button" id="link-copy">Скопировать ссылку</button>${navigator.share?'<button class="secondary" type="button" id="link-share">Поделиться</button>':''}</div><button class="text-button" type="button" id="link-rotate">Сменить ссылку</button>`;
      $('#link-copy').onclick=async()=>{try{await navigator.clipboard.writeText(r.link.url);toast('Ссылка скопирована.');}catch{fallbackCopy(r.link.url);}};
      $('#link-share')?.addEventListener('click',()=>navigator.share({title:'SÕL',text:'Занятия со мной в студии SÕL — регистрируйтесь по ссылке',url:r.link.url}).catch(()=>{}));
      $('#link-rotate').onclick=()=>{body.innerHTML='<p>Старая ссылка перестанет работать. Уже зарегистрированные клиенты останутся в вашем списке.</p><div class="dialog-footer"><button class="secondary" type="button" id="rotate-cancel">Отмена</button><button class="primary" type="button" id="rotate-go">Сменить ссылку</button></div>';
        $('#rotate-cancel').onclick=draw;$('#rotate-go').onclick=async e=>{e.target.disabled=true;try{const x=await api(scoped('/clients/link/rotate'),{method:'POST',body:{}});r.link=x.link;toast('Ссылка обновлена. Старая больше не работает.');draw();}catch(error){e.target.disabled=false;errorBox($('#invite-error'),error);}};};};
    draw();
  }
  // No clipboard access: the link is shown selected in the window to copy by hand.
  function fallbackCopy(url){const body=$('#invite-body');if(!body)return;body.insertAdjacentHTML('beforeend',`<label class="small">Скопируйте ссылку<input id="invite-link" readonly value="${esc(url)}"></label>`);const i=$('#invite-link');i.focus();i.select();toast('Скопируйте выделенную ссылку.');}

  // A client's card: contacts, upcoming sessions, history, notes, «Написать».
  async function card(container,clientId){
    container.innerHTML=screen('Клиент',`<div id="client-card">${loading()}</div>`,'profile?tab=clients');
    let r;try{r=await api(scoped(`/clients/${clientId}`));}catch(e){$('#client-card').innerHTML=failed(e);$('#mk-retry').onclick=()=>card(container,clientId);return;}
    const host=$('#client-card');if(!host)return;
    const c=r.client,tel=c.phone.replace(/[^0-9+]/g,'');
    const item=s=>`<div class="solOp"><div class="solPair"><b>${esc(fullDate(s.startsAt,zone))}</b><span>${s.status==='cancelled'?'Отменено':s.status==='completed'?'Прошло':''}</span></div><small>${time(s.startsAt,zone)}–${time(s.endsAt,zone)} · ${esc(s.roomName)}</small></div>`;
    const done=r.past.filter(x=>x.status!=='cancelled').length;
    host.innerHTML=`${person(c.name,[c.phone?`<a href="tel:${esc(tel)}">${esc(c.phone)}</a>`:'',c.email?`<a href="mailto:${esc(c.email)}">${esc(c.email)}</a>`:''].filter(Boolean).join('<br>'),`<strong>${done}</strong>${plural(done,'занятие','занятия','занятий')} в SÕL<br><small>С вами с ${esc(fullDate(c.since,zone))}</small>`,c.avatar)}
      ${c.status==='requested'?box('<p>Клиент отправил заявку.</p><div class="mk-two"><button class="cta" type="button" data-decide="accept">Принять</button><button class="sbutton" type="button" data-decide="decline">Отклонить</button></div>'):'<button class="cta primarySOL" type="button" id="client-write">Написать</button>'}
      ${box(`<h3>Ближайшие занятия</h3>${r.upcoming.length?r.upcoming.map(item).join(''):'<p>Ближайших занятий нет. Записать клиента можно в карточке аренды.</p>'}`)}
      ${r.past.length?box(fold(`История занятий · ${r.past.length}`,r.past.map(item).join(''))):''}
      ${c.status==='active'?`${box(`<form id="client-note"><label><h3>Заметки</h3><textarea name="note" rows="3" maxlength="2000" placeholder="Видны только вам: цели, ограничения, пожелания">${esc(c.note)}</textarea></label><div id="note-error" class="error" hidden></div><button class="sbutton" type="submit">Сохранить заметку</button></form>`)}
      <button class="accountExit" type="button" data-decide="remove">Убрать из моих клиентов</button>`:''}`;
    $('#client-write')?.addEventListener('click',()=>ctx.openClientChat(clientId));
    $$('[data-decide]',host).forEach(b=>b.onclick=()=>decide(clientId,b.dataset.decide,()=>{cache=null;if(b.dataset.decide==='accept')card(container,clientId);else location.hash='#/clients';}));
    const f=$('#client-note');
    if(f)f.onsubmit=async e=>{e.preventDefault();busy(f,true);clearError($('#note-error'));
      try{await api(scoped(`/clients/${clientId}/note`),{method:'PUT',body:{note:f.elements.note.value.trim()}});toast('Заметка сохранена.');}
      catch(error){errorBox($('#note-error'),error);}finally{if(f.isConnected)busy(f,false);}};
  }

  // A block in the booking card: who comes; the owner trainer edits it.
  async function attendees(host,booking,reopen){
    if(!host)return;
    let r;try{r=await api(scoped(`/bookings/${booking.id}/attendees`));}catch{host.remove();return;}
    if(!host.isConnected)return;
    if(!r.attendees.length&&!r.names.length&&!r.editable){host.remove();return;}
    const everyone=[...r.attendees.map(a=>a.name),...r.names];
    const marks=r.loyalty&&r.attendees.length&&(r.canMark||r.attendees.some(a=>a.attended!==null));
    const head=ctx.config.capabilities.manageAll?`<div class="attendees-head"><strong>Клиенты на занятии · ${everyone.length} из ${r.capacity}</strong>${r.editable?'<button class="text-button" type="button" id="attendees-edit">Указать клиентов</button>':''}</div>`:`Клиенты на занятии · ${everyone.length} из ${r.capacity}${r.editable?`<button class="sbutton" type="button" id="attendees-edit">${everyone.length?'Изменить клиентов':'Указать клиентов'}</button>`:''}`;
    host.innerHTML=`${head}${marks&&!r.names.length?'':everyone.length?`<p class="small">${(marks?r.names:everyone).map(esc).join(', ')}</p>`:'<p class="small muted">Клиенты не указаны.</p>'}${marks?`<ul class="att-marks">${r.attendees.map(a=>`<li><span>${esc(a.name)}${a.attended!==null&&a.checkedByStaff?'<span class="small muted"> · проверено студией</span>':''}${a.rays?`<span class="small muted"> · +${String(a.rays).replace('.',',')} Луч.</span>`:''}</span>${r.canMark?`<span class="att-pick"><button type="button" data-att="${esc(a.id)}" data-v="1" aria-pressed="${a.attended===true}">Был</button><button type="button" data-att="${esc(a.id)}" data-v="0" aria-pressed="${a.attended===false}">Не был</button></span>`:`<span class="small muted">${a.attended?'был на занятии':'не был'}</span>`}</li>`).join('')}</ul>${r.canMark&&r.attendees.some(a=>a.attended===null)?'<p class="small muted">Отметьте, кто был. Лучи начислятся клиенту, когда аренда оплачена.</p>':''}`:''}`;
    $$('[data-att]',host).forEach(b=>b.onclick=async()=>{$$('[data-att]',host).forEach(x=>{x.disabled=true;});try{await api(scoped(`/bookings/${booking.id}/attendance`),{method:'PUT',body:{marks:[{clientId:b.dataset.att,attended:b.dataset.v==='1'}]}});}catch(e){toast(e.message);}attendees(host,booking,reopen);});
    $('#attendees-edit')?.addEventListener('click',()=>{
      const picked=new Map(r.attendees.map(a=>[a.id,a.name]));for(const c of r.candidates)if(!picked.has(c.id))picked.set(c.id,null);
      let names=[...r.names];const label=new Map([...r.attendees,...r.candidates].map(c=>[c.id,c.name]));
      modal('Клиенты на занятии',`<form id="attendees-form"><p class="small muted">Необязательно. Всего в аренде мест: ${r.capacity}. Стоимость и оплата не меняются.</p><fieldset class="check-list" id="att-list"></fieldset><label class="search-field"><span class="sr-only">Поиск клиента</span><input type="search" id="att-q" placeholder="Найти клиента по имени или телефону"></label><div id="att-found"></div><div class="dir-own"><input id="att-name" maxlength="100" placeholder="Вписать имя незарегистрированного клиента" aria-label="Имя клиента"><button type="button" class="secondary small" id="att-add">Добавить</button></div><div id="att-names"></div><p class="small" id="attendees-count"></p><div id="attendees-error" class="error" hidden></div><div class="dialog-footer"><button class="primary" type="submit">Сохранить</button></div></form>`);
      const f=$('#attendees-form');
      const count=()=>[...picked.values()].filter(Boolean).length+names.length;
      const paint=()=>{$('#att-list').innerHTML=[...picked.keys()].map(id=>`<label class="check-row"><input type="checkbox" value="${esc(id)}"${picked.get(id)?' checked':''}><span>${esc(label.get(id))}</span></label>`).join('');
        $$('#att-list input').forEach(x=>x.onchange=()=>{if(x.checked&&count()>=r.capacity){x.checked=false;return;}picked.set(x.value,x.checked?label.get(x.value):null);paint();});
        $('#att-names').innerHTML=names.map((n,i)=>`<p class="small">${esc(n)} <button type="button" class="text-button small" data-drop="${i}">Убрать</button></p>`).join('');$$('[data-drop]').forEach(b=>b.onclick=()=>{names.splice(Number(b.dataset.drop),1);paint();});
        $('#attendees-count').textContent=`Указано ${count()} из ${r.capacity}.`;};
      let timer;$('#att-q').oninput=e=>{clearTimeout(timer);const q=e.target.value.trim();timer=setTimeout(async()=>{if(q.length<2){$('#att-found').innerHTML='';return;}try{const res=await api(scoped(`/registered-clients?${new URLSearchParams({q})}`));$('#att-found').innerHTML=res.clients.map(c=>`<button type="button" class="tp-result" data-found="${esc(c.id)}"><span>${esc(c.name)}${c.phone4?` · ${esc(c.phone4)}`:''}</span></button>`).join('')||'<p class="small muted">Никого не нашли.</p>';$$('[data-found]').forEach(b=>b.onclick=()=>{const c=res.clients.find(x=>x.id===b.dataset.found);if(count()>=r.capacity&&!picked.get(c.id))return;label.set(c.id,c.name);picked.set(c.id,c.name);$('#att-found').innerHTML='';$('#att-q').value='';paint();});}catch{}},250);};
      $('#att-add').onclick=()=>{const i=$('#att-name'),v=i.value.trim();if(v.length<2||count()>=r.capacity)return;names.push(v);i.value='';paint();};paint();
      f.onsubmit=async e=>{e.preventDefault();busy(f,true);try{const res=await api(scoped(`/bookings/${booking.id}/attendees`),{method:'PUT',body:{clientIds:[...picked].filter(([,v])=>v).map(([k])=>k),names}});closeModal();toast(res.added?'Клиенты записаны и получат уведомление.':'Сохранено.');reopen?.();}catch(error){errorBox($('#attendees-error'),error);}finally{if(f.isConnected)busy(f,false);}};
    });
  }
  // Stage 10b: the card clients see in the public catalogue (/trainers).
  async function anketa(container){
    {const html=`<p class="mk-note">Анкета показывается в каталоге тренеров студии. Клиент отправляет заявку, вы принимаете ее в разделе «Клиенты».</p><div id="anketa">${loading()}</div>`;container.innerHTML=container.dataset.tab?html:screen('Моя анкета',html);}
    let p;try{p=(await api(scoped('/trainer-profile'))).profile;}catch(e){$('#anketa').innerHTML=failed(e);$('#mk-retry').onclick=()=>anketa(container);return;}
    const host=$('#anketa');if(!host)return;
    const photoSrc=v=>`/api/v1${scoped('/trainer-profile/photo')}?v=${v}`,galleryUrl=id=>`/api/v1${scoped(`/trainer-profile/photos/${id}`)}`;
    const GALLERY={certificate:['Образование и сертификаты','certificates'],portfolio:['Фотографии','portfolio']};
    host.innerHTML=`<form id="anketa-form" class="anketa">
      <button type="button" class="sbutton mk-eye" id="anketa-eye">${icon('eye')}Посмотреть глазами клиента</button>
      ${box(`<h3>Направления тренировок</h3><div class="chipsSOL mk-chips" id="dir-chips"></div><div class="mk-inline"><input id="dir-new" maxlength="40" placeholder="Свое направление" aria-label="Свое направление"><button type="button" class="sbutton" id="dir-add">Добавить</button></div><small>Выберите направления SÕL или впишите свое, до 8.</small>`)}
      ${box(`<label><h3>О себе</h3><textarea name="about" rows="5" maxlength="2000" placeholder="Расскажите о себе и своем подходе к тренировкам">${esc(p.about)}</textarea></label><small id="about-count"></small><label><h3>Опыт</h3><input name="experience" maxlength="120" placeholder="Например: 5 лет" value="${esc(p.experience)}"></label>`)}
      ${box(`<h3>Стоимость занятий</h3><small>Ваша цена тренировки для клиентов с учетом аренды зала.</small><div id="price-rows"></div><button type="button" class="sbutton" id="price-add">Добавить стоимость</button>`)}
      ${Object.entries(GALLERY).map(([kind,[title]])=>box(`<h3>${title}</h3><div class="gallery-grid" id="gallery-${kind}"></div>`)).join('')}
      <div id="photo-error" class="error" hidden></div>
      ${box(`<label class="mk-check"><input type="checkbox" name="catalogVisible"${p.catalogVisible?' checked':''}><span>Показывать анкету клиентам<small>Имя, фото, направления, опыт и цены увидит любой, кто откроет каталог тренеров SÕL. Телефон и почта не показываются. Снимите галочку, чтобы скрыть анкету.</small></span></label><div id="anketa-studio"></div>`)}
      <div id="anketa-error" class="error" hidden></div><button class="cta primarySOL" type="submit">Сохранить</button><span id="anketa-open"></span></form>`;
    const f=$('#anketa-form');
    // ТЗ 22.11.2026: name and photo are edited only in the profile head (the pencil).
    const drawAvatar=()=>{if(!$('#anketa-avatar'))return;$('#anketa-avatar').innerHTML=`<div class="anketa-circle">${p.photo?`<img src="${esc(photoSrc(p.photo.version))}" alt="Ваше фото в анкете">`:`<span aria-hidden="true">${esc((p.firstName||ctx.session.user.name||'S')[0])}</span>`}</div><label class="text-button file-link">${p.photo?'Заменить фото':'Загрузить фото'}<input type="file" id="photo-input" accept="image/*" hidden></label>${p.photo?'<button class="text-button" type="button" id="photo-remove">Удалить</button>':''}`;
      $('#photo-input').onchange=async e=>{const file=e.target.files[0];if(!file)return;clearError($('#photo-error'));
        try{p=(await uploadJpeg(scoped('/trainer-profile/photo'),await shrink(file))).profile;toast('Фото сохранено.');drawAvatar();}catch(error){errorBox($('#photo-error'),error);}};
      $('#photo-remove')?.addEventListener('click',async()=>{try{p=(await api(scoped('/trainer-profile/photo'),{method:'DELETE'})).profile;toast('Фото удалено.');drawAvatar();}catch(error){errorBox($('#photo-error'),error);}});};
    const drawGallery=kind=>{const ids=p[GALLERY[kind][1]];
      $(`#gallery-${kind}`).innerHTML=`${ids.map(id=>`<div class="gallery-item"><img src="${esc(galleryUrl(id))}" alt="" loading="lazy"><button type="button" class="gallery-remove" data-remove="${esc(id)}" aria-label="Удалить фото">×</button></div>`).join('')}${ids.length<12?`<label class="gallery-add" aria-label="Добавить фото">＋<input type="file" accept="image/*" multiple hidden data-kind="${kind}"></label>`:''}`;
      $(`#gallery-${kind} [data-kind]`)?.addEventListener('change',async e=>{const files=[...e.target.files];clearError($('#photo-error'));
        for(const file of files){try{p=(await uploadJpeg(scoped(`/trainer-profile/photos/${kind}`),await shrink(file))).profile;}catch(error){errorBox($('#photo-error'),error);break;}}
        drawGallery(kind);});
      $$(`#gallery-${kind} [data-remove]`).forEach(b=>b.onclick=async()=>{try{p=(await api(scoped(`/trainer-profile/photos/${b.dataset.remove}`),{method:'DELETE'})).profile;drawGallery(kind);}catch(error){errorBox($('#photo-error'),error);}});};
    const drawStatus=()=>{const live=p.catalogVisible&&!p.studioHidden;
      $('#anketa-studio').innerHTML=p.studioHidden?'<p>Студия скрыла вашу анкету из каталога. Чтобы узнать причину, напишите администратору.</p>':'';
      $('#anketa-open').innerHTML=live?`<a class="sbutton mk-wide" href="${esc(new URL(p.publicUrl).pathname)}">Открыть опубликованную анкету</a>`:'';};
    drawAvatar();drawGallery('certificate');drawGallery('portfolio');drawStatus();
    const count=()=>{$('#about-count').textContent=`${f.elements.about.value.trim().length} из 2000`;};f.elements.about.oninput=count;count();
    // ТЗ 03.11.2026: directions come from the shared list; several prices with comments.
    let approved=[];try{approved=(await api(scoped('/training-directions'))).directions.map(d=>d.name);}catch{}
    const chosen=new Set(p.directions);
    // ТЗ 21.11.2026: SÕL directions are examples to pick; own ones are added at once and can be removed.
    const paintDirs=()=>{const all=[...new Set([...approved,...chosen])];$('#dir-chips').innerHTML=all.map(d=>{const own=!approved.includes(d);return `<button type="button" class="${own?'is-own':''}" data-dir="${esc(d)}" aria-pressed="${chosen.has(d)}"${own?` aria-label="${esc(d)} — убрать"`:''}>${esc(d)}${own?'<span aria-hidden="true"> ×</span>':''}</button>`;}).join('');$$('[data-dir]',f).forEach(b=>b.onclick=()=>{const d=b.dataset.dir;if(chosen.has(d))chosen.delete(d);else if(chosen.size<8)chosen.add(d);else toast('Можно выбрать до 8 направлений.');paintDirs();});};
    const addDir=()=>{const i=$('#dir-new'),name=i.value.trim().replace(/\s+/g,' ');if(name.length<2){toast('Название — от 2 символов.');return;}const known=[...approved,...chosen].find(x=>x.toLowerCase()===name.toLowerCase());if(!known&&chosen.size>=8){toast('Можно выбрать до 8 направлений.');return;}chosen.add(known||name);i.value='';paintDirs();toast('Направление добавлено. Не забудьте сохранить анкету.');};
    $('#dir-add').onclick=addDir;$('#dir-new').onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();addDir();}};paintDirs();
    $('#anketa-eye').onclick=()=>{readPrices();modal('Так анкету видит клиент',clientView({photo:p.photo,directions:[...chosen],about:f.elements.about.value.trim(),experience:f.elements.experience.value.trim(),prices:prices.filter(x=>x.rub!=='').map(x=>({amountMinor:Math.round(Number(x.rub)*100),comment:x.comment})),hidden:!p.catalogVisible||p.studioHidden}));wireView();};
    let prices=(p.prices||[]).map(x=>({rub:x.amountMinor/100,comment:x.comment}));
    const paintPrices=()=>{$('#price-rows').innerHTML=prices.map((x,i)=>`<div class="mk-inline anketa-price" data-i="${i}"><input type="number" min="0" step="1" inputmode="numeric" data-f="rub" value="${x.rub===''?'':esc(x.rub)}" placeholder="руб." aria-label="Стоимость, руб."><input data-f="comment" maxlength="120" value="${esc(x.comment)}" placeholder="Например: индивидуальное занятие, MAT" aria-label="Комментарий"><button type="button" class="arr" data-del-price="${i}" aria-label="Удалить стоимость">${CROSS}</button></div>`).join('');$$('[data-del-price]',f).forEach(b=>b.onclick=()=>{readPrices();prices.splice(Number(b.dataset.delPrice),1);paintPrices();});};
    const readPrices=()=>{prices=$$('.anketa-price',f).map(r=>({rub:r.querySelector('[data-f=rub]').value,comment:r.querySelector('[data-f=comment]').value}));};
    $('#price-add').onclick=()=>{readPrices();prices.push({rub:'',comment:''});paintPrices();};paintPrices();
    f.onsubmit=async e=>{e.preventDefault();busy(f,true);clearError($('#anketa-error'));
      try{const r=await api(scoped('/trainer-profile'),{method:'PUT',body:{directions:[...chosen],about:f.elements.about.value.trim(),experience:f.elements.experience.value.trim(),prices:(readPrices(),prices).filter(x=>x.rub!=='').map(x=>({amountMinor:Math.round(Number(x.rub)*100),comment:x.comment.trim()})),catalogVisible:f.elements.catalogVisible.checked}});
        p=r.profile;
        toast(p.catalogVisible&&!p.studioHidden?'Анкета сохранена и видна клиентам.':'Анкета сохранена. Клиентам она не видна.');drawStatus();}
      catch(error){errorBox($('#anketa-error'),error);}finally{if(f.isConnected)busy(f,false);}};
  }
  // ТЗ 25.12.2026, раздел 8: анкета глазами клиента; в предпросмотре заявка не отправляется.
  function clientView(p){const u=ctx.session.user;
    return person(u.name||'',`Тренер студии SÕL${p.experience?` · Опыт ${esc(p.experience)}`:''}`,`<div class="trainerPreview">${p.prices?.length?`<h3>Стоимость занятий</h3>${p.prices.map(x=>`<div><b>${money(x.amountMinor)}</b>${esc(x.comment||'')}</div>`).join('')}`:''}<section>${(p.directions||[]).map(t=>`<span>${esc(t)}</span>`).join('')}</section><p>${esc(p.about||'Здесь будет рассказ о вас.')}</p><button type="button" class="cta" data-want>Хочу заниматься</button><small data-want-note hidden>В предпросмотре заявка не отправляется.</small><ul><li>Тренер получит заявку и ответит в приложении.</li><li>Расписание, переносы и напоминания — в приложении SÕL.</li><li>Оплата занятий — напрямую тренеру.</li></ul>${p.hidden?'<p>Сейчас анкета скрыта от клиентов.</p>':''}</div>`,u.avatar);}
  const wireView=()=>$$('[data-want]').forEach(b=>b.onclick=()=>{b.nextElementSibling.hidden=false;});
  async function preview(container){
    container.innerHTML=screen('Анкета для клиентов',`<div id="view">${loading()}</div>`);
    try{const p=(await api(scoped('/trainer-profile'))).profile,host=$('#view');if(!host)return;host.innerHTML=`<div class="publicTrainer">${clientView({...p,hidden:!p.catalogVisible||p.studioHidden})}</div><a class="sbutton mk-wide" href="#/profile?tab=anketa">Изменить анкету</a>`;wireView();}
    catch(e){const host=$('#view');if(host){host.innerHTML=failed(e);$('#mk-retry').onclick=()=>preview(container);}}
  }
  // Re-encodes any picture to JPEG ≤ 1400 px (drops EXIF, GPS included).
  async function shrink(file){
    if(!file.type.startsWith('image/'))throw new Error('Выберите файл с фотографией.');
    const failed=()=>new Error('Не удалось открыть фото. Попробуйте JPEG или PNG.');
    // The page policy allows data: images, not blob:; createImageBitmap needs neither.
    let img;try{img=await createImageBitmap(file,{imageOrientation:'from-image'});}
    catch{const url=await new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=()=>reject(failed());r.readAsDataURL(file);});
      img=await new Promise((resolve,reject)=>{const i=new Image();i.onload=()=>resolve(i);i.onerror=()=>reject(failed());i.src=url;});}
    const w=img.naturalWidth||img.width,h=img.naturalHeight||img.height;if(!w||!h)throw failed();
    const scale=Math.min(1,1400/Math.max(w,h)),c=document.createElement('canvas');
    c.width=Math.round(w*scale);c.height=Math.round(h*scale);c.getContext('2d').drawImage(img,0,0,c.width,c.height);img.close?.();
    for(const q of [0.86,0.75,0.6]){const blob=await new Promise(r=>c.toBlob(r,'image/jpeg',q));if(blob&&blob.size<=1450000)return blob;}
    throw new Error('Фото слишком большое. Выберите другое.');
  }

  // Staff: the trainer's card in the catalogue, and «Скрыть из каталога».
  async function moderation(host,trainerId){
    if(!host)return;
    let r;try{r=await api(scoped(`/trainers/${trainerId}/catalog`));}catch{host.remove();return;}
    if(!host.isConnected)return;
    const state=r.studioHidden?'Скрыта студией':r.catalogVisible?'Видна клиентам':'Тренер не показывает анкету';
    host.innerHTML=`<div class="entry-row"><div><strong>Анкета в каталоге тренеров</strong><div class="small muted">${esc(state)}${r.headline?` · ${esc(r.headline)}`:''}</div></div><span class="action-row">${r.catalogVisible&&!r.studioHidden?`<a class="button secondary" href="${esc(new URL(r.publicUrl).pathname)}">Открыть</a>`:''}<button class="secondary" type="button" id="catalog-toggle">${r.studioHidden?'Вернуть в каталог':'Скрыть из каталога'}</button></span></div>`;
    $('#catalog-toggle').onclick=()=>{const hide=!r.studioHidden;
      modal(hide?'Скрыть анкету?':'Вернуть анкету?',`<p>${hide?'Анкета исчезнет из каталога тренеров. Тренер получит уведомление; вернуть анкету сможет только студия.':'Анкета снова появится в каталоге, если тренер ее показывает.'}</p><div class="dialog-footer"><button class="secondary" type="button" id="hide-cancel">Отмена</button><button class="primary" type="button" id="hide-go">${hide?'Скрыть':'Вернуть'}</button></div>`);
      $('#hide-cancel').onclick=closeModal;$('#hide-go').onclick=async()=>{try{await api(scoped(`/trainers/${trainerId}/catalog`),{method:'PUT',body:{hidden:hide}});closeModal();toast(hide?'Анкета скрыта.':'Анкета возвращена.');moderation(host,trainerId);}catch(e){toast(e.message);}};};
  }
  return {page,card,attendees,anketa,preview,moderation};
}
