import {api,scoped} from './api.js';
import {$,$$,esc,key,money,fullDate,time,option,modal,closeModal,toast,errorBox,clearError,busy,statusText,paymentText,methodText,dateKey,zonedISO,plural,bookingCard,hoursText,SUB_ART,ROOM_PHOTOS,techNote,chargeRules} from './ui.js';
import {durationLabel} from './bookings.js';
import {pushState,enablePush,disablePush,testPush} from './push.js';
import {detectBrowser,installGuide} from './install-guide.js';
import {DOCS,legalPage} from './legal.js';

// ТЗ §4: the trainer cabinet — home, rooms, profile, history, settings, help, documents.
export function createCabinet(ctx){
  const staff=!!ctx.config.capabilities.manageAll,currency=ctx.config.currencyCode,zone=ctx.config.studio.timezone;
  const policy=ctx.config.bookingPolicy,lateHours=Math.round((policy.trainerPenaltyFreeCancellationMinutes||360)/60),latePercent=(policy.trainerLateCancellationPenaltyBasisPoints||2000)/100;
  const roomImage=r=>r?.imageUrl&&/^\/(?!\/)/.test(r.imageUrl)?r.imageUrl:null;
  const firstName=()=>String(ctx.session.user.name||'').split(/\s+/)[0];
  const when=b=>`${fullDate(b.startsAt,zone)}, ${time(b.startsAt,zone)}–${time(b.endsAt,zone)}`;
  const isOwner=()=>(ctx.session.membership?.roles||[]).some(r=>(r.code||r)==='owner');
  let generation=0;
  const guard=()=>{const gen=++generation;return ()=>gen===generation;};

  // ---- Главная (07.10.2026) ----
  // The greeting follows the device clock; the day count follows the studio day.
  function greeting(){const h=new Date().getHours();return h>=5&&h<12?'Доброе утро':h>=12&&h<18?'Добрый день':h>=18&&h<23?'Добрый вечер':'Доброй ночи';}
  const BELL='<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15Z"/><path d="M10 20a2 2 0 0 0 4 0"/></svg>';
  async function home(container){
    const alive=guard();
    container.innerHTML=`<section class="home-top"><div><h1 class="greeting">${greeting()}, ${esc(firstName())}</h1><p class="today-line muted" id="home-today">&nbsp;</p></div><a class="bell" href="#/notifications" aria-label="Уведомления">${BELL}<span id="notification-count" class="counter" hidden></span></a></section>
      <section class="card home-card" id="home-next"><div class="section-head"><h2>Ближайшие аренды</h2><a class="go" href="#/history">Все бронирования</a></div><p role="status" class="muted">Загружаем…</p></section>
      <div id="home-residency" hidden></div>
      <section class="card home-card" id="home-subs"><div class="section-head"><h2>Абонементы</h2><a class="go" href="#/subscriptions">Подробнее</a></div><p role="status" class="muted">…</p></section>
      <section class="card home-card" id="home-luchi" hidden></section>
      <section class="card home-card"><div class="section-head"><div><h2>Залы студии</h2><p class="studio-address">ул. Пятницкая д. 46 стр. 2, эт. 2</p></div><a class="go" href="#/rooms">Все залы и цены</a></div><div class="room-grid">${ctx.config.rooms.filter(r=>r.active).map(r=>`<a class="room-square" href="#/rooms/${esc(r.code)}"><img src="${esc(ROOM_PHOTOS[r.code]||roomImage(r)||'')}" alt="" loading="lazy"><span>${esc(r.name)}</span></a>`).join('')}</div></section>`;
    ctx.refreshCounts?.();ctx.luchi?.homeCard($('#home-luchi'));ctx.residencyUI?.homeCard($('#home-residency'));
    const day=dateKey(new Date(),zone),from=zonedISO(day,'00:00',zone),to=new Date(Date.parse(from)+86400000).toISOString();
    const [upcoming,subs,todays]=await Promise.allSettled([api(scoped('/my-bookings?status=upcoming')),api(scoped('/trainer-subscriptions')),api(scoped(`/calendar?${new URLSearchParams({from,to})}`))]);
    if(!alive())return;
    if(todays.status==='fulfilled'){const n=todays.value.bookings.filter(b=>b.trainerId===ctx.session.user.id&&b.status!=='cancelled').length;
      $('#home-today').textContent=n?`Сегодня у тебя ${n} ${plural(n,'тренировка','тренировки','тренировок')}`:'Сегодня у тебя нет тренировок';}
    const next=$('#home-next');
    if(upcoming.status==='fulfilled'){const first=[...upcoming.value.bookings].filter(b=>b.status!=='cancelled').sort((a,b)=>a.startsAt.localeCompare(b.startsAt))[0];
      next.innerHTML=`<div class="section-head"><h2>Ближайшие аренды</h2><a class="go" href="#/history">Все бронирования</a></div>${first?`<div class="b-list">${bookingCard(first,zone)}</div>`:'<p class="muted">Предстоящих аренд пока нет.</p>'}<a class="button secondary small home-waitlist" href="#/waitlist">Лист ожидания</a>`;
      wireRows(next);}
    else next.innerHTML=`<h2>Ближайшие аренды</h2><div class="error" role="alert">${esc(upcoming.reason.message)}</div>`;
    if(subs.status==='fulfilled'){const list=subs.value.subscriptions.filter(s=>['active','scheduled','frozen','pending'].includes(s.status));
      $('#home-subs').innerHTML=`<div class="section-head"><h2>Абонементы</h2><a class="go" href="#/subscriptions">Подробнее</a></div>${list.length?`<div class="mini-subs">${list.map(s=>`<a class="mini-sub" href="#/subscriptions"><img src="${SUB_ART[s.roomGroup]||''}" alt=""><span class="mini-sub-text"><strong>${esc(s.name)}</strong><span>${s.status==='pending'?'Ожидает оплаты':`${esc(hoursText(s.remainingMinutes))} из ${esc(hoursText(s.creditMinutes))}`}</span><span class="sub-meter"><span style="width:${Math.round(100*Math.max(0,s.remainingMinutes)/s.creditMinutes)}%"></span></span></span></a>`).join('')}</div>`:'<p class="muted">Действующих абонементов пока нет.</p>'}`;}
  }
  function fromPrice(code){const list=ctx.config.prices.filter(p=>p.roomCode===code);if(!list.length)return '';const min=list.reduce((a,b)=>a.amountMinor<b.amountMinor?a:b);return `от ${money(min.amountMinor,currency)} · ${durationLabel(min.durationMinutes)}`;}
  function row(b){if(!staff)return `<li>${bookingCard(b,zone)}</li>`;return `<li><button class="booking-row" data-booking="${esc(b.id)}"><span><strong>${esc(b.roomName||b.roomCode)}</strong><span class="small muted">${esc(when(b))}</span></span><span class="row-badges"><span class="badge">${statusText[b.status]||esc(b.status)}</span><span class="badge payment-${esc(b.paymentStatus)}">${b.subscription&&!b.subscription.returned&&b.chargeMinor===0?'Абонемент':paymentText[b.paymentStatus]||''}</span></span></button></li>`;}
  function wireRows(root){$$('[data-booking]',root).forEach(b=>b.onclick=()=>ctx.openDetail(b.dataset.booking));}

  // ---- Залы ----
  function rooms(container,code){
    const list=ctx.config.rooms.filter(r=>r.active),room=list.find(r=>r.code===code);
    if(!room){container.innerHTML=`<section class="page-heading"><div><h1>Залы и цены</h1>${techNote(ctx.config)}<p class="muted">Окончание аренды не позже закрытия студии.</p></div></section><div class="room-cards">${list.map(r=>`<a class="room-card" href="#/rooms/${esc(r.code)}">${roomImage(r)?`<img src="${esc(roomImage(r))}" alt="" loading="lazy">`:''}<div><h2>${esc(r.name)}</h2><p class="small muted">${esc(fromPrice(r.code))}</p></div></a>`).join('')}</div>`;return;}
    const prices=ctx.config.prices.filter(p=>p.roomCode===room.code),durations=[...new Set(prices.map(p=>p.durationMinutes))].sort((a,b)=>a-b),clients=[...new Set(prices.map(p=>p.clientCount))].sort((a,b)=>a-b);
    const cell=(d,c)=>{const p=prices.find(x=>x.durationMinutes===d&&x.clientCount===c);return p?money(p.amountMinor,currency):'—';};
    container.innerHTML=`<article class="room-detail">${roomImage(room)?`<img src="${esc(roomImage(room))}" alt="Зал ${esc(room.name)}">`:''}<div><p class="eyebrow">ЗАЛ</p><h1>${esc(room.name)}</h1><p class="muted">${clients.length?`1 тренер + ${clients[0]===clients.at(-1)?clients[0]:`${clients[0]}–${clients.at(-1)}`} ${clients.at(-1)===1?'клиент':'клиента'}`:''}</p><div class="price-table" role="table" aria-label="Цены ${esc(room.name)}" style="--cols:${clients.length}"><div role="row" class="price-row head"><span role="columnheader">Длительность</span>${clients.map(c=>`<span role="columnheader">${c} ${c===1?'клиент':'клиента'}</span>`).join('')}</div>${durations.map(d=>`<div role="row" class="price-row"><span role="rowheader">${durationLabel(d)}</span>${clients.map(c=>`<span role="cell">${cell(d,c)}</span>`).join('')}</div>`).join('')}</div><ul class="rules small muted"><li>После аренды ${ctx.config.bufferMinutes} минут на подготовку зала.</li><li>Бесплатная отмена — не позднее чем за ${lateHours} ч до начала, позже удерживается ${latePercent}% стоимости.</li><li>Оплата в студии, депозитом, кэшбэком или абонементом.</li></ul><button class="primary" id="room-book">Забронировать ${esc(room.name)}</button></div></article>`;
    $('#room-book').onclick=()=>ctx.openBooking(null,{roomCode:room.code});
  }

  // ---- Профиль ----
  // 12.10.2026: three white cards with compact rows; the avatar opens the photo.
  // ТЗ 20.11.2026: the trainer's profile looks like the trainer card staff see —
  // a head card and tabs; «Шаблоны» is gone, «Долг», «Депозит» and «Кэшбэк» live
  // in «Кошелёк» only, «Обзор» shows the trainer's own history. «Выйти» is last.
  // ТЗ 21.11.2026: no «Обзор» and no «Забронировать» (the «+» in the bottom bar books);
  // «Анкета» opens first. ТЗ 22.11.2026: the tab is «Настройки» again, with the password.
  const TP_TABS=[['anketa','Анкета'],['wallet','Кошелёк'],['luchi','Лучи'],['bookings','Бронирования'],['residency','Резидентство'],['subscriptions','Абонементы'],['clients','Клиенты'],['history','История'],['settings','Настройки'],['documents','Документы'],['faq','FAQ']];
  function trainerProfile(container){
    const u=ctx.session.user,asked=ctx.routeQuery?.get('tab')==='notifications'?'settings':ctx.routeQuery?.get('tab');let tab=TP_TABS.some(([k])=>k===asked)?asked:'anketa';
    // ТЗ 21.11.2026: the head card as on the sample — photo, name / phone / e-mail, a pencil.
    container.innerHTML=`<section class="tp-card"><button type="button" class="tp-photo" id="avatar-open" aria-label="${u.avatar?'Заменить фото':'Добавить фото'}">${ctx.avatarHtml?ctx.avatarHtml(u,'large'):`<span class="avatar large" aria-hidden="true">${esc(u.name?.[0]||'S')}</span>`}</button><div class="tp-who"><h1 class="tp-name">${esc(u.name)}</h1>${u.phone?`<span class="tp-line">${esc(u.phone)}</span>`:'<span class="tp-line muted">Телефон не указан</span>'}${u.email?`<span class="tp-line">${esc(u.email)}</span>`:''}</div><a class="tp-edit" href="#/profile-edit" aria-label="Редактировать профиль"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16v4Z"/><path d="m13.5 6.5 4 4"/></svg></a></section>
      <div class="seg seg-scroll tp-tabs" role="tablist">${TP_TABS.map(([k,l])=>`<a role="tab" href="#" data-tab="${k}" aria-selected="${k===tab}">${l}</a>`).join('')}</div>
      <div id="tp-tab" class="tp-tab"></div>
      <div id="profile-error" class="error" hidden></div><button class="secondary logout-bottom" id="logout">Выйти</button>`;
    $('#avatar-open').onclick=()=>ctx.openAvatar?ctx.openAvatar():ctx.navigate('profile-edit');
    $('#logout').onclick=async e=>{e.target.disabled=true;try{await api('/auth/logout',{method:'POST'});ctx.signOut('Вы вышли из аккаунта.');}catch(error){errorBox($('#profile-error'),error);e.target.disabled=false;}};
    const show=()=>{const host=$('#tp-tab');host.innerHTML='';host.dataset.tab=tab;
      ({anketa:()=>ctx.trainerClients.anketa(host),clients:()=>ctx.trainerClients.page(host),
        wallet:()=>{ctx.walletUI.mount(host);host.insertAdjacentHTML('beforeend','<section class="card row-card tp-more"><a class="row-link" href="#/payments"><span>История оплат</span><span class="chev" aria-hidden="true">›</span></a></section>');},
        luchi:()=>ctx.luchi.mount(host),bookings:()=>history(host),residency:()=>ctx.residencyUI.profileTab(host),subscriptions:()=>ctx.subscriptionsUI.mount(host),history:()=>ownHistory(host),
        settings:()=>{settings(host);host.querySelector('.page-heading')?.remove();},
        documents:()=>documents(host),faq:()=>help(host)})[tab]();};
    $$('[data-tab]',container).forEach(a=>a.onclick=e=>{e.preventDefault();tab=a.dataset.tab;$$('[data-tab]',container).forEach(x=>x.setAttribute('aria-selected',String(x===a)));
      history_.replaceState(null,'',`#/profile${tab==='anketa'?'':`?tab=${tab}`}`);show();});
    show();
  }
  const history_=window.history;
  // «История»: the trainer's own actions (rentals, cancellations, payments, deposit…).
  async function ownHistory(host){
    const alive=guard();host.innerHTML='<p role="status" class="muted">Загружаем…</p>';
    try{const h=await api(scoped('/my-history'));if(!alive()||!host.isConnected)return;
      const entry=e=>`<li><${e.bookingId?`button type="button" data-booking="${esc(e.bookingId)}"`:'div'} class="session-line ${e.bookingId?'as-button':''}"><span><strong>${esc(e.label)}</strong><span class="small muted">${esc(fullDate(e.createdAt,zone))}, ${time(e.createdAt,zone)} · ${esc(e.by)}</span></span></${e.bookingId?'button':'div'}></li>`;
      let cursor=h.nextCursor;
      host.innerHTML=`<section class="card">${h.entries.length?`<ul class="session-lines" id="tp-history">${h.entries.map(entry).join('')}</ul><button type="button" class="text-button" id="tp-more"${cursor?'':' hidden'}>Показать ещё</button>`:'<p class="muted small">Здесь появятся ваши бронирования, оплаты и другие действия.</p>'}</section>`;
      wireRows(host);
      $('#tp-more')?.addEventListener('click',async e=>{e.target.disabled=true;try{const r=await api(scoped(`/my-history?${new URLSearchParams({cursor})}`));$('#tp-history').insertAdjacentHTML('beforeend',r.entries.map(entry).join(''));cursor=r.nextCursor;e.target.hidden=!cursor;wireRows($('#tp-history'));}catch(error){toast(error.message);}finally{e.target.disabled=false;}});
    }catch(e){if(alive())host.innerHTML=`<div class="error" role="alert">${esc(e.message)}</div>`;}
  }
  function profile(container){
    if(!staff)return trainerProfile(container);
    const u=ctx.session.user,c=ctx.config.capabilities;
    const groups=staff?[
      // 20.10.2026: Тренеры, Платежи и Чат — в нижнем меню; депозиты — в карточке тренера.
      ['Финансы',[['#/shift-close','Закрытие смены — деньги'],['#/revenue','Оказанные тренировки — выручка'],['#/finance','Платежи'],...(c.financeReport?[['#/finances','Финансовый отчёт']]:[])]],
      ['Работа студии',[['#/studio-clients','Клиенты'],['#/kiosk','Киоск'],['#/supplies','Расходники'],['#/discounts','Скидки'],...(isOwner()?[]:[['#/residency','Резидентство']]),['#/keys','Ключи от студии'],['#/reply-templates','Шаблоны ответов'],['#/subscriptions','Абонементы'],['#/waitlist','Лист ожидания'],['#/notifications','Уведомления'],...(c.teamManage?[['#/invites','Приглашения и код для сайта']]:[])]],
      ['Управление',[...(c.settingsManage||c.manageAll?[['#/studio','Настройки студии']]:[]),['#/promotions','Акции и скидки'],...(c.financeRead||c.financeReport?[['#/analytics','Аналитика']]:[]),...(isOwner()?[['#/residency','Резидентство']]:[]),...(c.permissionManage?[['#/staff','Сотрудники']]:[]),...(c.auditRead?[['#/audit','Журнал действий']]:[]),...(c.settingsManage?[['#/support','Обращения в поддержку']]:[])]],
      ['Настройки и информация',[['#/settings','Настройки'],['#/shifts','Расписание администраторов'],['#/documents','Документы'],['#/help','Помощь']]],
    ]:[
      ['Моя работа',[['#/history','Мои бронирования'],['#/clients','Мои клиенты'],['#/anketa','Анкета тренера'],['#/templates','Шаблоны']]],
      ['Финансы',[['#/subscriptions','Абонементы'],['#/wallet','Кошелёк'],['#/payments','История оплат']]],
      ['Настройки и информация',[['#/settings','Настройки'],['#/documents','Документы'],['#/help','FAQ']]],
    ];
    container.innerHTML=`<section class="card profile-head"><button type="button" class="avatar-btn" id="avatar-open" aria-label="Фото профиля">${ctx.avatarHtml?ctx.avatarHtml(u,'large'):`<span class="avatar large" aria-hidden="true">${esc(u.name?.[0]||'S')}</span>`}</button><div class="profile-who"><h2>${esc(u.name)}</h2><p class="muted">${esc(u.email)}${u.phone?` · ${esc(u.phone)}`:''}</p><a class="go" href="#/profile-edit">Редактировать</a></div></section>
      ${groups.filter(([,rows])=>rows.length).map(([title,rows])=>`<section class="card row-card"><h2 class="card-label">${esc(title)}</h2>${rows.map(([href,label])=>`<a class="row-link" href="${href}"><span>${esc(label)}</span><span class="chev" aria-hidden="true">›</span></a>`).join('')}</section>`).join('')}
      <div id="profile-error" class="error" hidden></div><button class="secondary logout-bottom" id="logout">Выйти</button>`;
    $('#avatar-open').onclick=()=>ctx.openAvatar?ctx.openAvatar():ctx.navigate('profile-edit');
    $('#logout').onclick=async e=>{e.target.disabled=true;try{await api('/auth/logout',{method:'POST'});ctx.signOut('Вы вышли из аккаунта.');}catch(error){errorBox($('#profile-error'),error);e.target.disabled=false;}};
  }
  function profileEdit(container){
    const u=ctx.session.user;
    container.innerHTML=`<section class="paper-card narrow-card"><h1>Редактировать профиль</h1><form id="profile-form"><label>Имя<input name="firstName" required minlength="2" maxlength="50" autocomplete="given-name" value="${esc(String(u.name||'').trim().split(/\s+/)[0]||'')}"></label><label>Фамилия<input name="lastName" maxlength="60" autocomplete="family-name" value="${esc(String(u.name||'').trim().split(/\s+/).slice(1).join(' '))}"></label><label>Телефон<input name="phone" type="tel" inputmode="tel" maxlength="32" autocomplete="tel" value="${esc(u.phone||'')}"${staff?'':' required minlength="10"'}></label><label>Дата рождения<input name="birthDate" type="date" min="1920-01-01" max="${new Date().toISOString().slice(0,10)}" value="${esc(u.birthDate||'')}"></label><label>Электронная почта<input value="${esc(u.email)}" disabled></label><p class="small muted">Почта — ваш логин. Чтобы изменить её, обратитесь к администратору студии.</p><div id="profile-form-error" class="error" hidden></div><button class="primary" type="submit">Сохранить</button></form></section>`;
    $('#profile-form').onsubmit=async e=>{e.preventDefault();const f=e.currentTarget;if(f.getAttribute('aria-busy')==='true')return;busy(f,true);clearError($('#profile-form-error'));
      try{const r=await api('/auth/profile',{method:'PATCH',body:{name:[f.elements.firstName.value.trim(),f.elements.lastName.value.trim()].filter(Boolean).join(' '),...(f.elements.phone.value.trim()?{phone:f.elements.phone.value.trim()}:{}),birthDate:f.elements.birthDate.value||''}});Object.assign(ctx.session.user,r.user);ctx.updateIdentity();toast('Профиль сохранён.');ctx.navigate('profile');}
      catch(error){errorBox($('#profile-form-error'),error);}finally{if(f.isConnected)busy(f,false);}};
  }

  // ---- История бронирований и оплат ----
  function history(container){
    let status='upcoming',cursor=null;const alive=guard();
    container.innerHTML=`<section class="page-heading"><div><p class="eyebrow">ИСТОРИЯ</p><h1>Мои бронирования</h1></div></section>${staff?'':'<button type="button" class="secondary history-waitlist" id="history-waitlist">Лист ожидания</button>'}<div class="segmented" role="tablist">${[['upcoming','Предстоящие'],['past','Прошедшие'],['cancelled','Отменённые'],['','Все']].map(([k,l])=>`<button role="tab" data-status="${k}" aria-selected="${k===status}">${l}</button>`).join('')}</div><ul class="booking-rows" id="history-list"></ul><p id="history-status" role="status" class="muted"></p><button class="secondary" id="history-more" hidden>Показать ещё</button>`;
    const load=async(reset)=>{if(reset){cursor=null;$('#history-list').innerHTML='';}$('#history-status').textContent='Загружаем…';
      try{const params=new URLSearchParams({...(status?{status}:{}),...(cursor?{cursor}:{})});const r=await api(scoped(`/my-bookings${params.size?`?${params}`:''}`));if(!alive())return;
        const list=status==='upcoming'?[...r.bookings].sort((a,b)=>a.startsAt.localeCompare(b.startsAt)):r.bookings;
        $('#history-list').insertAdjacentHTML('beforeend',list.map(b=>!staff?row(b):row(b).replace('</span></span></button>',`</span>${b.subscription&&!b.subscription.returned&&!b.chargeMinor?'':`<span class="small">${money(b.chargeMinor,currency)}</span>`}</span></button>`)).join(''));wireRows($('#history-list'));
        cursor=r.nextCursor;$('#history-more').hidden=!cursor;$('#history-status').textContent=$('#history-list').children.length?'':'Бронирований нет.';}
      catch(e){if(alive())$('#history-status').textContent=e.message;}};
    $$('[data-status]').forEach(b=>b.onclick=()=>{status=b.dataset.status;$$('[data-status]').forEach(x=>x.setAttribute('aria-selected',String(x===b)));load(true);});
    $('#history-more').onclick=()=>load(false);load(true);
    // ТЗ 15.11.2026: the trainer's whole waitlist, from «Мои бронирования».
    $('#history-waitlist')?.addEventListener('click',()=>{ctx.waitlistAll=true;location.hash='#/waitlist';});
  }
  function payments(container){
    let cursor=null;const alive=guard();
    container.innerHTML=`<section class="page-heading"><div><p class="eyebrow">ИСТОРИЯ</p><h1>История оплат</h1><p class="muted">Оплаты и возвраты за аренду и абонементы. Движение депозита и кэшбэка — в разделе «Кошелёк».</p></div></section><ol class="usage-list wallet-entries" id="payments-list"></ol><p id="payments-status" role="status" class="muted"></p><button class="secondary" id="payments-more" hidden>Показать ещё</button>`;
    const load=async()=>{$('#payments-status').textContent='Загружаем…';
      try{const r=await api(scoped(`/payment-history${cursor?`?cursor=${encodeURIComponent(cursor)}`:''}`));if(!alive())return;
        $('#payments-list').insertAdjacentHTML('beforeend',r.payments.map(p=>`<li><div class="entry-row"><strong>${p.entryType==='payment'?'Оплата':'Возврат'} · ${esc(p.kind==='booking'?`аренда ${p.title}`:`абонемент ${p.title}`)}</strong><span class="${p.entryType==='payment'?'debit':'credit'}">${p.entryType==='payment'?'':'+'}${money(p.amountMinor,currency)}</span></div><div class="small muted">${esc(methodText[p.method]||p.method)}${p.startsAt?` · аренда ${esc(fullDate(p.startsAt,zone))}`:''} · ${esc(fullDate(p.createdAt,zone))}, ${time(p.createdAt,zone)}</div></li>`).join(''));
        cursor=r.nextCursor;$('#payments-more').hidden=!cursor;$('#payments-status').textContent=$('#payments-list').children.length?'':'Оплат пока не было.';}
      catch(e){if(alive())$('#payments-status').textContent=e.message;}};
    $('#payments-more').onclick=load;load();
  }

  // ---- Настройки ----
  function settings(container){
    const standalone=matchMedia('(display-mode: standalone)').matches||navigator.standalone;
    container.innerHTML=`<section class="page-heading"><div><p class="eyebrow">НАСТРОЙКИ</p><h1>Настройки</h1></div></section><div class="profile-grid"><section class="paper-card"><h2>Пароль</h2><p class="muted small">После изменения потребуется войти заново на всех устройствах.</p><form id="password-form"><label>Текущий пароль<input name="currentPassword" type="password" autocomplete="current-password" required maxlength="128"></label><label>Новый пароль<input name="newPassword" type="password" autocomplete="new-password" minlength="12" maxlength="128" required></label><label>Повторите новый пароль<input name="confirm" type="password" autocomplete="new-password" minlength="12" maxlength="128" required></label><p class="small muted">Не менее 12 символов. Используйте уникальный пароль.</p><div id="password-error" class="error" hidden></div><button class="primary" type="submit">Сохранить пароль</button></form></section><section class="paper-card"><h2>Приложение на телефоне</h2>${standalone?'<p>Приложение уже установлено на этом устройстве.</p>':(g=>`<ol class="steps">${g.steps.map(x=>`<li>${x}</li>`).join('')}</ol>${g.note?`<p class="small muted">${g.note}</p>`:''}${g.apk?`<p><a class="button secondary" href="${g.apk}" download>Скачать приложение для Android (APK)</a></p><p class="small muted">Если телефон спросит, разрешите установку из этого источника.</p>`:''}`)(installGuide(detectBrowser({ua:navigator.userAgent,platform:navigator.platform,touchPoints:navigator.maxTouchPoints})))}<h2 class="spaced">Уведомления на телефоне</h2><div id="push-box"><p role="status" class="small">Проверяем…</p></div></section><section class="paper-card"><h2>Активные устройства</h2><p class="small muted">Где сейчас выполнен вход в ваш аккаунт.</p><div id="sessions-box"><p role="status" class="small">Загружаем…</p></div></section></div>`;
    renderPush();renderSessions();
    $('#password-form').onsubmit=async e=>{e.preventDefault();const f=e.currentTarget;if(f.elements.newPassword.value!==f.elements.confirm.value){errorBox($('#password-error'),new Error('Новые пароли не совпадают.'));return;}busy(f,true);
      try{await api('/auth/password',{method:'POST',body:{currentPassword:f.elements.currentPassword.value,newPassword:f.elements.newPassword.value}});ctx.signOut('Пароль изменён. Войдите с новым паролем.');}catch(error){errorBox($('#password-error'),error);}finally{if(f.isConnected)busy(f,false);}};
  }

  async function renderSessions(){
    const box=$('#sessions-box');if(!box)return;
    let list;try{list=(await api(scoped('/sessions'))).sessions;}catch(e){box.innerHTML=`<div class="error" role="alert">${esc(e.message)}</div>`;return;}
    if(!box.isConnected)return;
    const when=iso=>new Intl.DateTimeFormat('ru-RU',{day:'numeric',month:'long',hour:'2-digit',minute:'2-digit',timeZone:ctx.config.studio.timezone}).format(new Date(iso));
    const others=list.filter(s=>!s.current).length;
    box.innerHTML=`<ul class="usage-list device-list">${list.map(s=>`<li><div class="entry-row"><strong>${esc(s.device)}${s.current?' <span class="badge">это устройство</span>':''}</strong>${s.current?'':`<button class="text-button" type="button" data-session="${esc(s.id)}">Выйти</button>`}</div><div class="small muted">Вход ${esc(when(s.createdAt))} · активность ${esc(when(s.lastSeenAt))}</div></li>`).join('')}</ul>${others?`<button class="secondary" type="button" id="sessions-others">Выйти на всех других устройствах (${others})</button>`:''}`;
    const run=async(path,message)=>{try{await api(scoped(path),{method:'POST'});toast(message);renderSessions();}catch(e){toast(e.message);}};
    $$('[data-session]',box).forEach(b=>b.onclick=()=>run(`/sessions/${b.dataset.session}/revoke`,'Устройство отключено.'));
    $('#sessions-others')?.addEventListener('click',()=>run('/sessions/revoke-others','Вы вышли на всех других устройствах.'));
  }
  async function renderPush(){
    const box=$('#push-box');if(!box)return;
    let state;try{state=await pushState();}catch{state='unsupported';}
    if(!box.isConnected)return;
    const text={'install-first':'На iPhone уведомления работают только в установленном приложении: добавьте SÕL на экран «Домой» (выше) и откройте его оттуда.',
      unsupported:'Этот браузер не поддерживает уведомления. Откройте SÕL в Safari на iPhone или в Chrome на Android.',
      unavailable:'Уведомления на телефон пока не настроены студией.',
      denied:'Уведомления запрещены для SÕL. Разрешите их в настройках телефона (Настройки → Уведомления → SÕL) и вернитесь сюда.',
      off:'Уведомления на этом устройстве выключены.',on:'Уведомления на этом устройстве включены.'}[state];
    box.innerHTML=`<p class="small">${esc(text)}</p>${state==='off'?'<button class="primary" type="button" id="push-on">Включить уведомления</button>':''}${state==='on'?'<div class="action-row"><button class="secondary" type="button" id="push-test">Прислать проверочное</button><button class="secondary" type="button" id="push-off">Выключить</button></div>':''}<div id="push-error" class="error" hidden></div>`;
    const act=(id,fn,done)=>$('#'+id)?.addEventListener('click',async e=>{e.currentTarget.disabled=true;try{await fn();if(done)toast(done);renderPush();}catch(error){errorBox($('#push-error'),error);e.currentTarget.disabled=false;}});
    act('push-on',enablePush,'Уведомления включены.');act('push-off',disablePush,'Уведомления выключены.');act('push-test',testPush,'Отправили — уведомление придёт в течение минуты.');
  }

  // ---- Помощь (текст студии от 08.10.2026) ----
  // Дополнение №3 §8: two kinds of questions — about the studio (answered by
  // the administrator in the chat) and technical (sent to support with a
  // description and a screenshot).
  async function help(container){
    let luchiOn=false;try{luchiOn=(await api(scoped('/loyalty/me'),{quietAuth:true})).enabled;}catch{}
    if(!container.isConnected)return;
    // 23.10.2026: answers checked against the studio's rules (regulation v1.0
    // and the live settings): 6 hours, 20%, 5 minutes, 60 + 7 days, 1% cashback.
    const online=ctx.online?.available(),buffer=ctx.config.bufferMinutes,rules=chargeRules(ctx.config);
    const durationsText=rules.map(([d])=>hoursText(d)).join(', ').replace(/, ([^,]*)$/,' или $1');
    const cashbackFaq=luchiOn?[['Что такое Лучи?',['Лучи — бонусы за завершённые и оплаченные аренды. Их можно потратить в Киоске студии и на привилегии для аренды.','Лучи не сгорают, не обмениваются на деньги и не передаются. Баланс, заказы и правила — в разделе «Лучи».']],['Что с прежним кэшбэком?',['Новый кэшбэк больше не начисляется: вместо него начисляются Лучи.','Накопленный кэшбэк сохраняется, им можно оплатить аренду или абонемент.']]]
      :[['Как работает кэшбэк?',['Кэшбэк — 1% от фактически оплаченной суммы аренды. Он начисляется после завершения занятия.','На часть, оплаченную кэшбэком, новый кэшбэк не начисляется. При возврате денег начисленный за них кэшбэк списывается.','Депозит и кэшбэк хранятся и списываются отдельно.']]];
    const studioFaq=[
        ['Бронирование',[
          ['Как забронировать зал?',['Нажмите «+» внизу экрана, выберите зал, дату, количество клиентов, длительность и свободное время.',`Длительность брони: ${durationsText}.`,'Бронирование подтверждается сразу — стоимость видна до подтверждения.']],
          ['Как отменить бронирование?',['Отмена бесплатна, если до начала занятия осталось 6 часов или больше. Оплаченная сумма возвращается, а списанные часы — на абонемент.','Если до начала меньше 6 часов, удерживается 20% от стоимости аренды. С момента начала стоимость удерживается полностью.','Аренду по часовому абонементу можно отменить бесплатно в любое время до начала: минуты вернутся полностью. После начала минуты не возвращаются.','Точные суммы приложение покажет перед отменой.']],
          ['Как перенести бронирование?',['Изменить время, зал или количество клиентов можно в карточке брони, если до начала осталось 6 часов или больше.','Если до начала меньше 6 часов, напишите администратору: при переносе удерживается 20%, а при уважительной причине администратор может перенести без удержания.']],
          ['Что будет, если я не приду?',['Если вы не пришли и не отменили аренду заранее, администратор отмечает неявку.','Время было закреплено за вами, поэтому стоимость аренды не возвращается.']]]],
        ['Оплата, депозит и кэшбэк',[
          ['Как оплатить аренду?',[`Оплатить можно ${online?'онлайн картой или СБП, ':''}с депозита, кэшбэком, абонементом или в студии — наличными, картой или переводом.`,'Способы можно совмещать: кэшбэк и депозит списываются первыми, остаток — другим способом.','Оплату в студии отмечает администратор.']],
          ['Как работает депозит?',['Депозит — ваш баланс в студии для оплаты аренды и абонементов.',online?'Пополнить его можно самостоятельно в разделе «Кошелёк» — онлайн картой или СБП — или у администратора.':'Пополнить его можно у администратора студии.','Депозит не уходит в минус: списывается не больше, чем есть на балансе.']],
          ...cashbackFaq]],
        ['Абонементы',[
          ['Как работают абонементы?',['Абонемент — это пакет часов аренды залов одной группы: MAT (MAT 1 и MAT 2), REFORMER 1 или SPLIT REFORMER.','Абонемент действует 60 дней. Срок начинается с первого занятия по абонементу.','Абонемент MAT рассчитан на занятия с 1 клиентом: каждый дополнительный клиент оплачивается отдельно по действующему прайсу SÕL.','Купить абонемент можно в разделе «Абонементы» — кнопка «Купить абонемент».']],
          ['Как списываются часы?',[buffer?`Списывается всё время аренды вместе с ${buffer} техническими минутами:`:'Списывается ровно длительность брони — 5 технических минут уже входят в неё:',rules.map(([d,m])=>`${hoursText(d)} — ${hoursText(m)} абонемента;`),'Если вы отменили бронь вовремя, часы возвращаются на абонемент. При поздней отмене часы тоже возвращаются, но удерживается 20% от разовой стоимости аренды.']],
          ['Можно ли заморозить абонемент?',['Да, суммарно до 7 календарных дней — одним или несколькими периодами.','Срок действия продлевается на дни заморозки. Пока абонемент заморожен, им нельзя оплатить новую бронь.','Заморозить нельзя, пока на эти даты есть брони по абонементу: сначала отмените или перенесите их.']]]],
        ['Лист ожидания',[
          ['Что делать, если время занято?',['Выберите занятое время и нажмите «Встать в лист ожидания».','Если место освободится, оно закрепляется за тем, кто записался первым, — вы получите уведомление.','Закреплённое время нужно подтвердить и оплатить как обычную бронь. Если время начала наступит, а вы не подтвердили, заявка закроется без оплаты.']],
          ['Где посмотреть свои заявки?',['В разделе «Календарь» → «Лист ожидания». Там же можно подтвердить закреплённое время, отказаться от него или выйти из очереди.']]]],
        ['Правила студии',[
          ['Что такое 5 технических минут?',buffer?[`После каждого занятия ${buffer} минут отводится на подготовку зала к следующей аренде.`]:['Последние 5 минут каждой брони — на освобождение зала и техническую проверку администратором. Они уже входят в длительность: бронь с 17:30 до 18:30 — это занятие до 18:25 и проверка зала до 18:30.','Пожалуйста, освобождайте зал за 5 минут до окончания бронирования. Следующая аренда может начаться сразу в 18:30.']]]],
        ['Другие вопросы',[
          ['Как связаться со студией?',['Нажмите «Написать администратору» — откроется чат со студией. Администратор поможет с бронированием, оплатой, абонементами и другими вопросами.']]]]
    ];
    const techFaq=[
        ['Как восстановить пароль?',['На экране входа нажмите «Забыли пароль?» и укажите почту — придёт ссылка для нового пароля.','Если письмо не пришло, проверьте папку «Спам» или попросите ссылку у администратора студии.']],
        ['Не приходят уведомления',['Откройте «Профиль» → «Настройки» → «Приложение на телефоне» и включите уведомления на этом устройстве.','На iPhone уведомления работают, только если приложение добавлено на экран «Домой».','Проверьте, что уведомления для браузера разрешены в настройках телефона.']],
        ['Приложение не загружается или показывает белый экран',['Проверьте интернет и обновите страницу.','Если не помогло — закройте приложение полностью и откройте снова.','Если проблема повторяется, отправьте обращение ниже: опишите, что делали, и приложите скриншот.']],
        ['Как установить приложение на телефон?',['Откройте «Профиль» → «Настройки» → «Приложение на телефоне» и следуйте подсказке для вашего телефона.']]
    ];
    const body=parts=>parts.map(x=>Array.isArray(x)?`<ul>${x.map(li=>`<li>${esc(li)}</li>`).join('')}</ul>`:`<p>${esc(x)}</p>`).join('');
    const accordion=list=>`<div class="list-card faq-card">${list.map(([q,a])=>`<details><summary><span>${esc(q)}</span><span class="chev" aria-hidden="true">⌄</span></summary><div class="faq-answer">${body(a)}</div></details>`).join('')}</div>`;
    const tab=ctx.routeQuery?.get('tab')==='tech'?'tech':'studio';
    container.innerHTML=`<section class="page-heading"><div><h1>Помощь</h1><p class="muted">Выберите тему вопроса.</p></div></section>
      <div class="seg seg-wide" role="tablist" id="help-tabs"><a role="tab" href="#" data-help="studio" aria-selected="${tab==='studio'}">Вопросы по работе студии</a><a role="tab" href="#" data-help="tech" aria-selected="${tab==='tech'}">Технические вопросы</a></div>
      <div id="help-studio"${tab==='studio'?'':' hidden'}><button type="button" class="primary big help-write" id="help-chat">Написать администратору</button>${studioFaq.map(([title,list])=>`<h2 class="help-group">${esc(title)}</h2>${accordion(list)}`).join('')}</div>
      <div id="help-tech"${tab==='tech'?'':' hidden'}>${accordion(techFaq)}
        <section class="paper-card support-card"><h2>Обращение в поддержку</h2><p class="small muted">Опишите, что произошло и что вы делали перед этим. Скриншот поможет разобраться быстрее.</p>
          <form id="support-form"><label>Описание проблемы<textarea name="body" rows="4" maxlength="4000" required minlength="5" placeholder="Например: при оплате брони экран завис"></textarea></label>
            <div class="support-file"><span class="bk-label">Скриншот <span class="optional">необязательно</span></span><label class="button secondary support-pick"><input type="file" name="screenshot" accept="image/png,image/jpeg" class="sr-only">Прикрепить скриншот</label></div><div id="support-preview" class="support-preview" hidden></div>
            <div id="support-error" class="error" hidden></div><button class="primary" type="submit">Отправить обращение</button></form></section></div>`;
    $$('[data-help]').forEach(a=>a.onclick=e=>{e.preventDefault();const t=a.dataset.help;$$('[data-help]').forEach(x=>x.setAttribute('aria-selected',String(x===a)));$('#help-studio').hidden=t!=='studio';$('#help-tech').hidden=t!=='tech';});
    $('#help-chat').onclick=()=>ctx.startChat?ctx.startChat(ctx.session.user.id):location.hash='#/messages';
    const form=$('#support-form');let shot=null;
    form.elements.screenshot.onchange=async e=>{const file=e.target.files[0];shot=null;const box=$('#support-preview');box.hidden=true;clearError($('#support-error'));if(!file)return;
      try{shot=await screenshotData(file);box.innerHTML=`<img src="data:${shot.type};base64,${shot.data}" alt="Скриншот"><button type="button" class="text-button small" id="support-drop">Убрать</button>`;box.hidden=false;
        $('#support-drop').onclick=()=>{shot=null;form.elements.screenshot.value='';box.hidden=true;};}
      catch(error){form.elements.screenshot.value='';errorBox($('#support-error'),error);}};
    form.onsubmit=async e=>{e.preventDefault();clearError($('#support-error'));const text=form.elements.body.value.trim();
      if(text.length<5){errorBox($('#support-error'),'Опишите проблему — хотя бы несколько слов.');form.elements.body.focus();return;}
      busy(form,true);
      try{await api(scoped('/support'),{method:'POST',body:{body:text,page:location.hash.slice(0,300),userAgent:navigator.userAgent.slice(0,300),screenshot:shot}});
        form.reset();shot=null;$('#support-preview').hidden=true;toast('Обращение отправлено. Мы разберёмся и ответим.');}
      catch(error){errorBox($('#support-error'),error);}finally{if(form.isConnected)busy(form,false);}};
  }
  // A screenshot is shrunk to at most 1600 px and sent as JPEG.
  async function screenshotData(file){
    if(!/^image\/(png|jpeg)$/.test(file.type))throw new Error('Приложите картинку PNG или JPEG.');
    // The page's policy allows data: images only (no blob: URLs).
    const url=await new Promise((ok,bad)=>{const r=new FileReader();r.onload=()=>ok(r.result);r.onerror=()=>bad(new Error('Не удалось открыть картинку.'));r.readAsDataURL(file);});
    const img=await new Promise((ok,bad)=>{const i=new Image();i.onload=()=>ok(i);i.onerror=()=>bad(new Error('Не удалось открыть картинку.'));i.src=url;});
    const scale=Math.min(1,1600/Math.max(img.naturalWidth,img.naturalHeight)),c=document.createElement('canvas');
    c.width=Math.round(img.naturalWidth*scale);c.height=Math.round(img.naturalHeight*scale);c.getContext('2d').drawImage(img,0,0,c.width,c.height);
    for(const q of [0.82,0.7,0.55,0.4]){const data=c.toDataURL('image/jpeg',q).split(',')[1];if(data.length*0.75<1_500_000)return {type:'image/jpeg',data};}
    throw new Error('Скриншот слишком большой. Выберите картинку поменьше.');
  }

  // ---- Документы (08.10.2026): open inside the app ----
  function documents(container){
    container.innerHTML=`<section class="page-heading"><div><h1>Документы</h1><p class="muted">Правовая информация и условия аренды студии.</p></div></section><nav class="list-card doc-list" aria-label="Документы">${DOCS.map(([id,t])=>`<a class="doc-row" href="#/document/${id}"><span>${esc(t)}</span><span class="chev" aria-hidden="true">›</span></a>`).join('')}</nav>`;
  }
  const documentPage=(container,id)=>legalPage(container,id);
  // ТЗ 22.12.2026: «Лучи» as a page of its own — from the home card and from notifications.
  function luchi(container){
    if(staff){ctx.navigate('kiosk');return;}
    container.innerHTML='<section class="page-heading"><div><h1>Лучи</h1></div></section><div id="luchi-host"></div>';
    ctx.luchi.mount($('#luchi-host'),{tab:ctx.routeQuery?.get('tab')||'kiosk',order:ctx.routeQuery?.get('order')});
  }
  return {home,luchi,rooms,profile,profileEdit,history,payments,settings,help,documents,documentPage};
}
