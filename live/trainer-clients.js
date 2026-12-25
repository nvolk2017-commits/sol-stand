import {api,scoped,uploadJpeg} from './api.js';
import {$,$$,esc,toast,modal,closeModal,errorBox,clearError,busy,fullDate,time,plural,avatarHtml,money} from './ui.js';
import {qrSvg,qrPng} from './qr.js';

// Stage 10: a trainer's clients — personal link, list, requests, and who
// comes to a rental (at most the booking's client count).
export function createTrainerClients(ctx){
  const zone=ctx.config.studio.timezone;
  const clientsWord=n=>n%10===1&&n%100!==11?'клиент':[2,3,4].includes(n%10)&&![12,13,14].includes(n%100)?'клиента':'клиентов';

  // 12.10.2026: «Мои клиенты» — search, «Пригласить клиента» (the link in a
  // small window, never on the page), requests, the list with photos; a client
  // opens on their card. «Анкета для клиентов» is its own subsection.
  let cache=null;
  // ТЗ 01.12.2026: a link and a QR code for a client to pay the studio online.
  const STATUS={open:'Ожидает оплаты',paid:'Оплачено'};
  async function loadPayLinks(){const box=$('#pay-links-list');if(!box)return;
    try{const r=await api(scoped('/client-payment-links'));if(!box.isConnected)return;
      box.innerHTML=r.links.length?`<ul class="pay-link-list">${r.links.slice(0,20).map(l=>`<li class="pay-link-row is-${esc(l.status)}"><span><strong>${money(l.amountMinor,ctx.config.currencyCode)}</strong><span class="small muted">${l.clientName?`${esc(l.clientName)} · `:''}${esc(fullDate(l.createdAt,zone))}${l.comment?` · ${esc(l.comment)}`:''}</span></span><span class="badge ${l.status==='paid'?'payment-paid':'payment-awaiting'}">${STATUS[l.status]||esc(l.status)}</span>${l.status==='open'?`<button type="button" class="text-button small" data-revoke="${esc(l.id)}">Отменить</button>`:''}</li>`).join('')}</ul>`:'<p class="small muted">Ссылок пока нет.</p>';
      $$('[data-revoke]',box).forEach(b=>b.onclick=async()=>{if(!confirm('Отменить ссылку? По ней больше нельзя будет оплатить.'))return;try{await api(scoped(`/client-payment-links/${b.dataset.revoke}`),{method:'DELETE'});toast('Ссылка отменена.');loadPayLinks();}catch(e){toast(e.message);}});}
    catch(e){box.innerHTML=`<p class="small error">${esc(e.message)}</p>`;}}
  async function newPayLink(){
    let clients=[];try{const r=await api(scoped('/clients'));clients=r.clients||[];}catch{}
    modal('Ссылка на оплату',`<form id="pl-form" class="compact-form"><label>Сумма, ₽<input name="amount" type="number" inputmode="decimal" min="1" step="1" required></label>
      <label>Клиент <span class="optional">необязательно</span><select name="clientId"><option value="">Не выбран</option>${clients.map(c=>`<option value="${esc(c.id)}">${esc(c.name)}</option>`).join('')}</select></label>
      <label>За что <span class="optional">необязательно</span><input name="comment" maxlength="200" placeholder="Например: персональная тренировка"></label>
      <p class="small muted">Оплата поступит на счёт студии SÕL. Вам придёт уведомление, когда клиент оплатит.</p><div id="pl-error" class="error" hidden></div>
      <div class="dialog-footer"><button type="button" class="secondary" id="pl-cancel">Отмена</button><button type="submit" class="primary">Создать</button></div></form>`);
    $('#pl-cancel').onclick=closeModal;
    $('#pl-form').onsubmit=async e=>{e.preventDefault();const f=e.currentTarget;busy(f,true);clearError($('#pl-error'));
      try{const r=await api(scoped('/client-payment-links'),{method:'POST',body:{amountMinor:Math.round(Number(f.elements.amount.value)*100),...(f.elements.clientId.value?{clientId:f.elements.clientId.value}:{}),...(f.elements.comment.value.trim()?{comment:f.elements.comment.value.trim()}:{})}});
        showPayLink(r);loadPayLinks();}
      catch(error){errorBox($('#pl-error'),error);if(f.isConnected)busy(f,false);}};
  }
  function showPayLink(r){
    modal('Ссылка готова',`<div class="pay-link-done"><p class="pay-link-sum">${money(r.amountMinor,ctx.config.currencyCode)}</p><div class="pay-link-qr">${qrSvg(r.url,{px:220})}</div>
      <p class="small muted">Покажите QR-код клиенту или отправьте ссылку в любом мессенджере.</p><input class="pay-link-url" value="${esc(r.url)}" readonly aria-label="Ссылка на оплату">
      <div class="dialog-footer"><button type="button" class="secondary" id="pl-save">Сохранить QR</button><button type="button" class="secondary" id="pl-share">Отправить</button><button type="button" class="primary" id="pl-copy">Скопировать ссылку</button></div></div>`);
    $('#pl-copy').onclick=async()=>{try{await navigator.clipboard.writeText(r.url);toast('Ссылка скопирована.');}catch{$('.pay-link-url').select();toast('Скопируйте ссылку из поля.');}};
    $('#pl-share').onclick=async()=>{if(navigator.share){try{await navigator.share({title:'Оплата в SÕL',text:`Оплата ${money(r.amountMinor,ctx.config.currencyCode)}`,url:r.url});}catch{}}else $('#pl-copy').click();};
    $('#pl-save').onclick=async()=>{const a=document.createElement('a');a.href=await qrPng(r.url);a.download='SOL-oplata-QR.png';document.body.appendChild(a);a.click();a.remove();};
  }
  async function page(container){
    container.innerHTML=`<section class="page-heading"><div><h1>Мои клиенты</h1></div></section>
      <div class="clients-tools"><label class="search-field"><span class="sr-only">Поиск клиента</span><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><circle cx="11" cy="11" r="6.5"/><path d="m16 16 4 4"/></svg><input type="search" id="client-search" placeholder="Поиск по имени или телефону" autocomplete="off" enterkeyhint="search"></label>
      <button type="button" class="primary" id="invite-client">Пригласить клиента</button></div>
      <div id="trainer-clients"><p role="status">Загружаем…</p></div>
      <section class="card pay-links" id="pay-links"><div class="section-head"><h2>Оплата от клиентов</h2><button type="button" class="primary small" id="pay-link-new">Создать ссылку на оплату</button></div>
        <p class="small muted">Клиент платит онлайн напрямую студии SÕL — по ссылке или QR-коду. Деньги поступают на счёт студии, здесь виден статус.</p><div id="pay-links-list"><p role="status" class="small muted">Загружаем…</p></div></section>
      <section class="card row-card"><a class="row-link" href="#/anketa"><span><strong>Анкета для клиентов</strong><span class="small muted row-hint">Как вас видят в каталоге тренеров</span></span><span class="chev" aria-hidden="true">›</span></a></section>`;
    $('#invite-client').onclick=()=>invite(container);
    $('#pay-link-new').onclick=()=>newPayLink();loadPayLinks();
    let r;try{r=cache=await api(scoped('/clients'));}catch(e){$('#trainer-clients').innerHTML=`<div class="error" role="alert">${esc(e.message)}</div>`;return;}
    const host=$('#trainer-clients');if(!host)return;
    const row=c=>`<a class="client-row" href="#/clients/${esc(c.id)}" data-search="${esc(`${c.name} ${c.phone} ${c.email}`.toLowerCase())}">${avatarHtml(c.avatar,c.name)}<span class="client-row-text"><strong>${esc(c.name)}</strong><span class="small muted">${c.sessions?`${c.sessions} ${plural(c.sessions,'занятие','занятия','занятий')}`:'Ещё не было занятий'}${c.phone?` · ${esc(c.phone)}`:''}</span></span><span class="chev" aria-hidden="true">›</span></a>`;
    host.innerHTML=`${r.requests.length?`<section class="card"><h2 class="card-label">Заявки · ${r.requests.length}</h2><div class="request-list">${r.requests.map(c=>`<div class="request-row">${avatarHtml(c.avatar,c.name)}<span class="client-row-text"><strong>${esc(c.name)}</strong><span class="small muted">${esc([c.phone,c.email].filter(Boolean).join(' · '))}</span></span><span class="request-actions"><button class="primary small-button" type="button" data-decide="accept" data-client="${esc(c.id)}">Принять</button><button class="secondary small-button" type="button" data-decide="decline" data-client="${esc(c.id)}">Отклонить</button></span></div>`).join('')}</div></section>`:''}
      <section class="list-card client-list">${r.clients.length?r.clients.map(row).join(''):`<div class="empty-state small-empty"><h2>Пока никого</h2><p class="muted">Нажмите «Пригласить клиента» и отправьте ссылку — клиент зарегистрируется по ней и появится здесь.</p></div>`}</section><p class="muted small" id="client-none" hidden>Никого не нашли.</p>`;
    const search=$('#client-search');
    search.oninput=()=>{const q=search.value.trim().toLowerCase();let shown=0;$$('.client-row',host).forEach(a=>{const ok=!q||a.dataset.search.includes(q);a.hidden=!ok;if(ok)shown++;});$('#client-none').hidden=!q||shown>0||!r.clients.length;};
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
    modal('Пригласить клиента','<div class="invite-box"><p class="muted">Отправьте клиенту вашу личную ссылку. По ней он зарегистрируется и сразу попадёт в ваш список.</p><div id="invite-body"><p role="status">Готовим ссылку…</p></div><div id="invite-error" class="error" hidden></div></div>');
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
    container.innerHTML='<div id="client-card"><p role="status">Загружаем…</p></div>';
    let r;try{r=await api(scoped(`/clients/${clientId}`));}catch(e){$('#client-card').innerHTML=`<section class="page-heading"><div><h1>Клиент</h1></div></section><div class="error" role="alert">${esc(e.message)}</div>`;return;}
    const host=$('#client-card');if(!host)return;
    const c=r.client,tel=c.phone.replace(/[^0-9+]/g,'');
    const item=s=>`<li class="session-line${s.status==='cancelled'?' is-cancelled':''}"><span><strong>${esc(fullDate(s.startsAt,zone))}</strong><span class="small muted">${time(s.startsAt,zone)}–${time(s.endsAt,zone)} · ${esc(s.roomName)}</span></span>${s.status==='cancelled'?'<span class="badge">Отменено</span>':s.status==='completed'?'<span class="badge">Прошло</span>':''}</li>`;
    host.innerHTML=`<section class="page-heading"><div><h1>${esc(c.name)}</h1></div></section>
      <section class="card client-head">${avatarHtml(c.avatar,c.name,'ava-lg')}<div class="client-contacts">${c.phone?`<a href="tel:${esc(tel)}">${esc(c.phone)}</a>`:''}<a href="mailto:${esc(c.email)}">${esc(c.email)}</a><span class="small muted">С вами с ${esc(fullDate(c.since,zone))}</span></div></section>
      ${c.status==='requested'?`<section class="card"><p>Клиент отправил заявку.</p><div class="action-row"><button class="primary" type="button" data-decide="accept">Принять</button><button class="secondary" type="button" data-decide="decline">Отклонить</button></div></section>`:`<button class="primary big" type="button" id="client-write">Написать</button>`}
      <section class="card"><h2 class="card-label">Ближайшие занятия</h2>${r.upcoming.length?`<ul class="session-lines">${r.upcoming.map(item).join('')}</ul>`:'<p class="muted small">Ближайших занятий нет. Записать клиента можно в карточке аренды в календаре.</p>'}</section>
      ${r.past.length?`<section class="card"><details class="history"><summary>История занятий · ${r.past.length}</summary><ul class="session-lines">${r.past.map(item).join('')}</ul></details></section>`:''}
      ${c.status==='active'?`<section class="card"><form id="client-note"><label><span class="card-label">Заметки</span><textarea name="note" rows="3" maxlength="2000" placeholder="Видны только вам: цели, ограничения, пожелания">${esc(c.note)}</textarea></label><div id="note-error" class="error" hidden></div><div class="action-row"><button class="secondary" type="submit">Сохранить заметку</button></div></form></section>
      <button class="text-button danger-text" type="button" data-decide="remove">Убрать из моих клиентов</button>`:''}`;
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
    host.innerHTML=`<div class="attendees-head"><strong>Клиенты на занятии · ${everyone.length} из ${r.capacity}</strong>${r.editable?'<button class="text-button" type="button" id="attendees-edit">Указать клиентов</button>':''}</div>${marks&&!r.names.length?'':everyone.length?`<p class="small">${(marks?r.names:everyone).map(esc).join(', ')}</p>`:'<p class="small muted">Клиенты не указаны.</p>'}${marks?`<ul class="att-marks">${r.attendees.map(a=>`<li><span>${esc(a.name)}${a.attended!==null&&a.checkedByStaff?'<span class="small muted"> · проверено студией</span>':''}${a.rays?`<span class="small muted"> · +${String(a.rays).replace('.',',')} Луч.</span>`:''}</span>${r.canMark?`<span class="att-pick"><button type="button" data-att="${esc(a.id)}" data-v="1" aria-pressed="${a.attended===true}">Был</button><button type="button" data-att="${esc(a.id)}" data-v="0" aria-pressed="${a.attended===false}">Не был</button></span>`:`<span class="small muted">${a.attended?'был на занятии':'не был'}</span>`}</li>`).join('')}</ul>${r.canMark&&r.attendees.some(a=>a.attended===null)?'<p class="small muted">Отметьте, кто был. Лучи начислятся клиенту, когда аренда оплачена.</p>':''}`:''}`;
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
    container.innerHTML='<section class="page-heading anketa-page-head"><div><h1>Анкета для клиентов</h1><p class="muted">Анкета показывается на открытой странице тренеров студии. Клиенты выбирают тренера и отправляют заявку — вы принимаете её в разделе «Мои клиенты».</p></div></section><div id="anketa"><p role="status">Загружаем…</p></div>';
    let p;try{p=(await api(scoped('/trainer-profile'))).profile;}catch(e){$('#anketa').innerHTML=`<div class="error" role="alert">${esc(e.message)}</div>`;return;}
    const host=$('#anketa');if(!host)return;
    const photoSrc=v=>`/api/v1${scoped('/trainer-profile/photo')}?v=${v}`,galleryUrl=id=>`/api/v1${scoped(`/trainer-profile/photos/${id}`)}`;
    const GALLERY={certificate:['Образование и сертификаты','certificates'],portfolio:['Фотографии','portfolio']};
    host.innerHTML=`<form id="anketa-form" class="anketa paper-card">
      <div class="my-anketa-head"><div><h2>Моя анкета</h2><p class="small muted">Информация для ваших клиентов</p></div><button type="button" class="my-anketa-open" id="anketa-public" aria-label="Открыть анкету"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 16 16 8M9 8h7v7"/></svg></button></div>
      <button type="button" class="my-anketa-eye" id="anketa-eye"><span>Посмотреть анкету глазами клиента</span><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z"/><circle cx="12" cy="12" r="3"/></svg></button>
      <div class="anketa-directions"><h3 class="my-anketa-label">Направления тренировок</h3><div class="dir-tags" id="dir-chips"></div><div class="dir-own"><input id="dir-new" maxlength="40" placeholder="Своё направление" aria-label="Своё направление"><button type="button" class="secondary small" id="dir-add">Добавить</button></div><p class="small muted">Нажмите на направление SÕL, чтобы выбрать его, или впишите своё — оно сразу появится в анкете.</p></div>
      <hr class="my-anketa-rule">
      <label class="my-anketa-about"><span class="my-anketa-label">О себе</span><textarea name="about" rows="5" maxlength="2000" placeholder="Расскажите о себе и своём подходе к тренировкам...">${esc(p.about)}</textarea><span class="small muted field-hint" id="about-count"></span></label>
      <label>Опыт<input name="experience" maxlength="120" value="${esc(p.experience)}"><span class="small muted field-hint">например: 5 лет</span></label><div class="anketa-prices"><h2 class="wz-label">Стоимость занятий</h2><div id="price-rows"></div><button type="button" class="text-button small" id="price-add">+ Добавить стоимость</button><p class="small muted">Ваша цена тренировки для клиентов с учетом аренды зала</p></div>
      ${Object.entries(GALLERY).map(([kind,[title]])=>`<div class="anketa-gallery"><h2 class="wz-label">${title}</h2><div class="gallery-grid" id="gallery-${kind}"></div></div>`).join('')}
      <div id="photo-error" class="error" hidden></div>
      <label class="check-row visibility-row"><input type="checkbox" name="catalogVisible"${p.catalogVisible?' checked':''}><span><strong>✅ Анкета видна клиентам</strong><span class="small muted">Анкета появится в каталоге тренеров. Снимите галочку, чтобы скрыть её.</span></span></label>
      <div id="anketa-studio"></div>
      <div id="anketa-error" class="error" hidden></div><div class="action-row"><button class="primary" type="submit">Сохранить</button><span id="anketa-open"></span></div></form>`;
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
      $('#anketa-studio').innerHTML=p.studioHidden?'<p class="notice">Студия скрыла вашу анкету из каталога. Чтобы узнать причину, напишите администратору.</p>':'';
      $('#anketa-open').innerHTML=live?`<a class="button secondary" href="${esc(new URL(p.publicUrl).pathname)}">Открыть мою анкету</a>`:'';};
    drawAvatar();drawGallery('certificate');drawGallery('portfolio');drawStatus();
    const count=()=>{$('#about-count').textContent=`${f.elements.about.value.trim().length} из 2000`;};f.elements.about.oninput=count;count();
    // ТЗ 03.11.2026: directions come from the shared list; several prices with comments.
    let approved=[];try{approved=(await api(scoped('/training-directions'))).directions.map(d=>d.name);}catch{}
    const chosen=new Set(p.directions);
    // ТЗ 21.11.2026: SÕL directions are examples to pick; own ones are added at once and can be removed.
    const paintDirs=()=>{const all=[...new Set([...approved,...chosen])];$('#dir-chips').innerHTML=all.map(d=>{const own=!approved.includes(d);return `<button type="button" class="dir-tag${own?' is-own':''}" data-dir="${esc(d)}" aria-pressed="${chosen.has(d)}"${own?` aria-label="${esc(d)} — убрать"`:''}>${esc(d)}${own?'<span aria-hidden="true"> ×</span>':''}</button>`;}).join('');$$('[data-dir]',f).forEach(b=>b.onclick=()=>{const d=b.dataset.dir;if(chosen.has(d))chosen.delete(d);else if(chosen.size<8)chosen.add(d);else toast('Можно выбрать до 8 направлений.');paintDirs();});};
    const addDir=()=>{const i=$('#dir-new'),name=i.value.trim().replace(/\s+/g,' ');if(name.length<2){toast('Название — от 2 символов.');return;}const known=[...approved,...chosen].find(x=>x.toLowerCase()===name.toLowerCase());if(!known&&chosen.size>=8){toast('Можно выбрать до 8 направлений.');return;}chosen.add(known||name);i.value='';paintDirs();toast('Направление добавлено. Не забудьте сохранить анкету.');};
    $('#dir-add').onclick=addDir;$('#dir-new').onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();addDir();}};paintDirs();
    // «Посмотреть анкету глазами клиента»: the public page when it is shown, otherwise a preview.
    const preview=()=>{const live=p.catalogVisible&&!p.studioHidden;if(live){const a=document.createElement('a');a.href=new URL(p.publicUrl).pathname;document.body.append(a);a.click();a.remove();return;}
      const u=ctx.session.user,name=u.name||'';readPrices();
      modal('Так анкету увидят клиенты',`<div class="anketa-preview">${u.avatar?`<img class="anketa-preview-photo" src="${esc(u.avatar)}" alt="">`:''}<h2>${esc(name)}</h2>${f.elements.experience.value.trim()?`<p class="small muted">Опыт: ${esc(f.elements.experience.value.trim())}</p>`:''}<div class="dir-tags">${[...chosen].map(d=>`<span class="dir-tag is-static">${esc(d)}</span>`).join('')}</div><p class="anketa-preview-about">${esc(f.elements.about.value.trim()||'Здесь будет рассказ о вас.')}</p>${prices.filter(x=>x.rub!=='').map(x=>`<p class="small"><strong>${esc(x.rub)} ₽</strong>${x.comment?` · ${esc(x.comment)}`:''}</p>`).join('')}<p class="notice">${p.studioHidden?'Студия скрыла анкету из каталога.':'Сейчас анкета скрыта от клиентов: отметьте «Анкета видна клиентам» и сохраните.'}</p></div>`);};
    $('#anketa-eye').onclick=preview;$('#anketa-public').onclick=preview;
    let prices=(p.prices||[]).map(x=>({rub:x.amountMinor/100,comment:x.comment}));
    const paintPrices=()=>{$('#price-rows').innerHTML=prices.map((x,i)=>`<div class="anketa-price" data-i="${i}"><input type="number" min="0" step="1" inputmode="numeric" data-f="rub" value="${x.rub===''?'':esc(x.rub)}" placeholder="₽" aria-label="Стоимость, ₽"><input data-f="comment" maxlength="120" value="${esc(x.comment)}" placeholder="Например: индивидуальное занятие, MAT" aria-label="Комментарий"><button type="button" class="round-btn" data-del-price="${i}" aria-label="Удалить стоимость">×</button></div>`).join('');$$('[data-del-price]',f).forEach(b=>b.onclick=()=>{readPrices();prices.splice(Number(b.dataset.delPrice),1);paintPrices();});};
    const readPrices=()=>{prices=$$('.anketa-price',f).map(r=>({rub:r.querySelector('[data-f=rub]').value,comment:r.querySelector('[data-f=comment]').value}));};
    $('#price-add').onclick=()=>{readPrices();prices.push({rub:'',comment:''});paintPrices();};paintPrices();
    f.onsubmit=async e=>{e.preventDefault();busy(f,true);clearError($('#anketa-error'));
      try{const r=await api(scoped('/trainer-profile'),{method:'PUT',body:{directions:[...chosen],about:f.elements.about.value.trim(),experience:f.elements.experience.value.trim(),prices:(readPrices(),prices).filter(x=>x.rub!=='').map(x=>({amountMinor:Math.round(Number(x.rub)*100),comment:x.comment.trim()})),catalogVisible:f.elements.catalogVisible.checked}});
        p=r.profile;
        toast(p.catalogVisible&&!p.studioHidden?'Анкета сохранена и видна клиентам.':'Анкета сохранена. Клиентам она не видна.');drawStatus();}
      catch(error){errorBox($('#anketa-error'),error);}finally{if(f.isConnected)busy(f,false);}};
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
      modal(hide?'Скрыть анкету?':'Вернуть анкету?',`<p>${hide?'Анкета исчезнет из каталога тренеров. Тренер получит уведомление; вернуть анкету сможет только студия.':'Анкета снова появится в каталоге, если тренер её показывает.'}</p><div class="dialog-footer"><button class="secondary" type="button" id="hide-cancel">Отмена</button><button class="primary" type="button" id="hide-go">${hide?'Скрыть':'Вернуть'}</button></div>`);
      $('#hide-cancel').onclick=closeModal;$('#hide-go').onclick=async()=>{try{await api(scoped(`/trainers/${trainerId}/catalog`),{method:'PUT',body:{hidden:hide}});closeModal();toast(hide?'Анкета скрыта.':'Анкета возвращена.');moderation(host,trainerId);}catch(e){toast(e.message);}};};
  }
  return {page,card,attendees,anketa,moderation};
}
