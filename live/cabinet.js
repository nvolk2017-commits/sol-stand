import {api,scoped} from './api.js';
import {$,$$,esc,key,money,fullDate,time,option,modal,closeModal,toast,errorBox,clearError,busy,statusText,paymentText,methodText,dateKey,zonedISO,plural,bookingCard,hoursText,SUB_ART,ROOM_PHOTOS,techNote,chargeRules} from './ui.js';
import {durationLabel} from './bookings.js';
import {pushState,enablePush,disablePush,testPush} from './push.js';
import {detectBrowser,installGuide} from './install-guide.js';
import {DOCS,legalPage,openLegal} from './legal.js';
import {createTrainerProfile} from './trainer-profile.js';
import {mountTimeline} from './history-ui.js';
import {wink} from './solumi.js';
import {brandmark,passTile,back,flow,hallPhoto,HALLS,byHall,arrow,bres,loading,failed,nothing,tabs as glassTabs,screen,fold,icon,SAND} from './maket.js';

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

  // Экран раздела: у тренера — стрелка назад и заголовок макета, у сотрудников — прежний заголовок. Внутри вкладки профиля заголовок уже есть.
  const page=(container,title,html,{note='',ref='profile'}={})=>{const inner=container.dataset?.tab;
    container.innerHTML=staff?`<section class="page-heading"><div><h1>${title}</h1>${note?`<p class="muted">${note}</p>`:''}</div></section>${html}`:inner?`${note?`<p class="mk-note">${note}</p>`:''}${html}`:screen(title,`${note?`<p class="mk-note">${note}</p>`:''}${html}`,ref);};
  const card=(html,cls='')=>staff?`<section class="paper-card ${cls}">${html}</section>`:`<section class="icebox solBox ${cls}">${html}</section>`;
  // ---- Главная (07.10.2026) ----
  // The greeting follows the device clock; the day count follows the studio day.
  function greeting(){const h=new Date().getHours();return h>=5&&h<12?'Доброе утро':h>=12&&h<18?'Добрый день':h>=18&&h<23?'Добрый вечер':'Доброй ночи';}
  // ТЗ 25.12.2026, раздел 3: порядок и вид главной — как в макете.
  async function home(container){
    const alive=guard(),list=byHall(ctx.config.rooms.filter(r=>r.active)),order=['REFORMER_1','SPLIT_REFORMER','MAT_2','MAT_1'];
    const gallery=[...list].sort((a,b)=>order.indexOf(a.code)-order.indexOf(b.code));
    const rent=(title,text)=>`${brandmark}<div class="label">Ближайшая аренда</div><h2>${title}</h2><span class="time">${text}</span><span class="lensArrow" aria-hidden="true">→</span>`;
    container.innerHTML=flow(`<section class="sec" id="home-news-head" hidden><h2>Новости студии</h2><a href="#/highlights">Все →</a></section><div class="news" id="home-news" hidden></div>
      <div class="hello"><h1>${greeting()},<br>${esc(firstName())}</h1><span class="sun"><img src="/sol-stand/assets/maket/solumi.webp" alt="SÕLUMI"></span></div>
      <a class="rent" id="home-next" href="#/history">${rent('Мои бронирования','Загружаем…')}</a>
      <a class="rent" id="home-res" href="#/profile?tab=residency" hidden></a>
      <div id="home-pass">${passTile()}</div>
      <section class="sec rooms"><h2>Залы студии</h2><a href="#/rooms">Подробнее →</a></section>
      <div class="gallery">${gallery.map(r=>`<a href="#/rooms/${esc(r.code)}"><img src="${esc(HALLS[r.code]?.[0]||roomImage(r)||'')}" style="object-position:50% ${HALLS[r.code]?.[2]??70}%" alt=""><strong>${esc(r.name)}</strong></a>`).join('')}</div>
      <a class="gift" id="home-luchi" href="#/profile?tab=luchi" hidden><div class="present" aria-hidden="true"></div><h2>Собирай лучи —<br>получай подарки</h2><span id="home-rays">В каталог →</span></a>`);
    wink($('.sun',container));ctx.refreshCounts?.();ctx.highlights?.strip($('#home-news'),$('#home-news-head'));ctx.residencyUI?.campaign?.();ctx.residencyUI?.homeCard($('#home-res'));
    if(ctx.config.capabilities.loyalty!==false)api(scoped('/loyalty/me')).then(r=>{const el=$('#home-luchi');if(!alive()||!el||r.enabled===false||r.active===false)return;el.hidden=false;const n=r.balance??r.available??0;$('#home-rays').textContent=`${new Intl.NumberFormat('ru-RU').format(n)} ${plural(n,'луч','луча','лучей')} · В каталог →`;}).catch(()=>{});
    const [upcoming,subs]=await Promise.allSettled([api(scoped('/my-bookings?status=upcoming')),api(scoped('/trainer-subscriptions'))]);
    if(!alive()||!$('#home-next'))return;
    const next=$('#home-next');
    if(upcoming.status==='fulfilled'){const b=upcoming.value.bookings.filter(b=>b.status!=='cancelled').sort((a,b)=>a.startsAt.localeCompare(b.startsAt))[0];
      next.innerHTML=b?rent(esc(b.roomName||b.roomCode),`${dateKey(new Date(),zone)===dateKey(b.startsAt,zone)?'Сегодня':esc(new Intl.DateTimeFormat('ru-RU',{day:'numeric',month:'long',timeZone:zone}).format(new Date(b.startsAt)))} · ${time(b.startsAt,zone)}–${time(b.endsAt,zone)}`):rent('Мои бронирования','Нет предстоящих бронирований');}
    else next.innerHTML=rent('Мои бронирования','Не удалось загрузить. Откройте раздел');
    $('#home-pass').innerHTML=passTile(subs.status==='fulfilled'?subs.value.subscriptions:null);
  }
  function fromPrice(code){const list=ctx.config.prices.filter(p=>p.roomCode===code);if(!list.length)return '';const min=list.reduce((a,b)=>a.amountMinor<b.amountMinor?a:b);return `от ${money(min.amountMinor,currency)} · ${durationLabel(min.durationMinutes).replace(/мин(ут)?$/,'мин.')}`;}
  function row(b){if(!staff)return `<li>${bookingCard(b,zone)}</li>`;return `<li><button class="booking-row" data-booking="${esc(b.id)}"><span><strong>${esc(b.roomName||b.roomCode)}</strong><span class="small muted">${esc(when(b))}</span></span><span class="row-badges"><span class="badge">${statusText[b.status]||esc(b.status)}</span><span class="badge payment-${esc(b.paymentStatus)}">${b.subscription&&!b.subscription.returned&&b.chargeMinor===0?'Абонемент':paymentText[b.paymentStatus]||''}</span></span></button></li>`;}
  function wireRows(root){$$('[data-booking]',root).forEach(b=>b.onclick=()=>ctx.openDetail(b.dataset.booking));}

  // ---- Залы ----
  function rooms(container,code){
    const list=ctx.config.rooms.filter(r=>r.active),room=list.find(r=>r.code===code);
    if(!room){container.innerHTML=flow(`${back('Залы и цены','home')}<div class="icebox note">${brandmark}<p>Время бронирования включает 5 минут на техническую проверку зала администратором.</p><p>Пожалуйста, освобождайте зал за 5 минут до окончания бронирования.</p></div><div class="closing">Окончание аренды не позже закрытия студии.</div>${byHall(list).map(r=>`<a class="icebox hallcard" href="#/rooms/${esc(r.code)}">${hallPhoto(r.code,r.name)}<div class="hallcaption"><div><b>${esc(r.name)}</b><small>${esc(fromPrice(r.code))}</small></div><span class="arr">${arrow()}</span></div></a>`).join('')}`);return;}
    const prices=ctx.config.prices.filter(p=>p.roomCode===room.code),durations=[...new Set(prices.map(p=>p.durationMinutes))].sort((a,b)=>a-b),clients=[...new Set(prices.map(p=>p.clientCount))].sort((a,b)=>a-b);
    // ТЗ 25.12.2026: a price already set for a later date is shown beside the current one.
    const next=ctx.config.nextPrices,later=next?next.prices.filter(p=>p.roomCode===room.code&&prices.some(x=>x.durationMinutes===p.durationMinutes&&x.clientCount===p.clientCount&&x.amountMinor!==p.amountMinor)):[],laterDay=next?new Intl.DateTimeFormat('ru-RU',{day:'numeric',month:'long',year:'numeric',timeZone:zone}).format(new Date(next.from)).replace(/\s?г\.$/,''):'';
    const people=n=>`${n} ${plural(n,'клиент','клиента','клиентов')}`,short=d=>({30:'30 мин',60:'1 ч',90:'1 ч 30 мин',120:'2 ч'})[d]||durationLabel(d),bare=v=>money(v).replace(/\s?руб\.$/,'');
    const find=(l,d,c)=>l.find(x=>x.durationMinutes===d&&x.clientCount===c),wide=clients.length>3;
    const table=(l,label,pick)=>`<table aria-label="${esc(label)}"><thead><tr><th>Время</th>${clients.map(c=>`<th scope="col">${wide?c:people(c)}</th>`).join('')}</tr></thead><tbody>${durations.map(d=>`<tr><td>${short(d)}</td>${clients.map(c=>{const p=find(l,d,c);return `<td>${p?pick?`<button type="button" data-rate="${d}:${c}" aria-label="${short(d)}, ${people(c)}, ${money(p.amountMinor)}">${bare(p.amountMinor)}</button>`:bare(p.amountMinor):'—'}</td>`;}).join('')}</tr>`).join('')}</tbody></table>`;
    container.innerHTML=flow(`<div class="detail">${HALLS[room.code]?hallPhoto(room.code,room.name):roomImage(room)?`<div class="hallphoto"><img src="${esc(roomImage(room))}" alt=""></div>`:''}<button type="button" class="arr" data-back="rooms" aria-label="Назад">${arrow(true)}</button></div><div class="rlabel">ЗАЛ</div><h1 class="roomtitle">${esc(room.name)}</h1><div class="capacity">${clients.length?`1 тренер + ${clients.length>1?`${clients[0]}–`:''}${people(clients.at(-1))}`:''}</div>
      <div class="ratepanel"><h3>Стоимость аренды, руб. <span>${wide?'Число клиентов':'Выберите тариф'}</span></h3>${table(prices,`Стоимость аренды в рублях, ${room.name}`,true)}</div>
      ${later.length?`<div class="ratepanel mk-later"><h3>С ${esc(laterDay)}, руб. <span>Новые цены</span></h3>${table(later,`Цены ${room.name} с ${laterDay}`)}</div>`:''}
      <ul class="rules"><li>Последние 5 минут аренды — на освобождение и проверку зала.</li><li>Условия отмены указаны в разделе 6 <a href="https://solcoworking.ru/oferta" target="_blank" rel="noopener">публичной оферты</a>.</li><li>Оплата в студии, депозитом, кэшбэком или абонементом.</li></ul><button type="button" class="cta" id="room-book">Забронировать ${esc(room.name)}</button>`);
    let chosen=null;const choose=(d,c)=>{const p=find(prices,d,c);if(!p)return;chosen={durationMinutes:d,clientCount:c};const t=$('.ratepanel table',container);$$('th',t).forEach((el,n)=>el.classList.toggle('chosen',n===clients.indexOf(c)+1));$$('tbody tr',t).forEach((el,n)=>el.classList.toggle('chosen',n===durations.indexOf(d)));$$('[data-rate]',t).forEach(x=>x.setAttribute('aria-pressed',x.dataset.rate===`${d}:${c}`));$('#room-book').textContent=`Забронировать · ${money(p.amountMinor)}`;};
    $$('[data-rate]',container).forEach(x=>x.onclick=()=>choose(...x.dataset.rate.split(':').map(Number)));
    if(prices.length)choose(durations[0],clients[0]);
    $('#room-book').onclick=()=>ctx.openBooking(null,{roomCode:room.code,...chosen});
  }

  // ---- Профиль ----
  // 12.10.2026: three white cards with compact rows; the avatar opens the photo.
  // ТЗ 20.11.2026: the trainer's profile looks like the trainer card staff see —
  // a head card and tabs; «Шаблоны» is gone, «Долг», «Депозит» and «Кэшбэк» live
  // in «Кошелек» only, «Обзор» shows the trainer's own history. «Выйти» is last.
  // ТЗ 21.11.2026: no «Обзор» and no «Забронировать» (the «+» in the bottom bar books);
  // «Анкета» opens first. ТЗ 22.11.2026: the tab is «Настройки» again, with the password.
  // ТЗ 24.12.2026: the profile is a page of sections (trainer-profile.js); here is what each section shows.
  const trainerProfile=createTrainerProfile(ctx,{anketa:host=>ctx.trainerClients.anketa(host),clients:host=>ctx.trainerClients.page(host),
    wallet:host=>ctx.walletUI.mount(host),
    luchi:host=>ctx.luchi.mount(host),bookings:host=>history(host),residency:host=>ctx.residencyUI.profileTab(host),subscriptions:host=>ctx.subscriptionsUI.mount(host),history:host=>ownHistory(host),
    settings:host=>settings(host),documents:host=>documents(host),faq:host=>help(host)});
  // «История» (ТЗ 24.12.2026): the same view as in the trainer's card of the studio.
  async function ownHistory(host){
    host.innerHTML='<p role="status" class="muted">Загружаем…</p>';
    try{await mountTimeline(host,{path:'/my-timeline',zone,currency,onOpen:wireRows,hint:'Здесь появятся ваши бронирования.'});}
    catch(e){if(host.isConnected)host.innerHTML=`<div class="error" role="alert">${esc(e.message)}</div>`;}
  }
  function profile(container){
    if(!staff)return trainerProfile.mount(container);
    const u=ctx.session.user,c=ctx.config.capabilities;
    const groups=[
      // 20.10.2026: Тренеры, Платежи и Чат — в нижнем меню; депозиты — в карточке тренера.
      ['Финансы',[['#/shift-close','Закрытие смены — деньги'],['#/revenue','Оказанные тренировки — выручка'],['#/finance','Платежи'],...(c.financeReport?[['#/finances','Финансовый отчет']]:[])]],
      ['Работа студии',[['#/studio-clients','Клиенты'],['#/kiosk','Каталог подарков'],['#/supplies','Расходники'],['#/discounts','Скидки'],...(isOwner()?[]:[['#/residency','Резидентство']]),['#/keys','Ключи от студии'],['#/highlights','Новости студии'],['#/reply-templates','Шаблоны ответов'],['#/subscriptions','Абонементы'],['#/waitlist','Лист ожидания'],['#/notifications','Уведомления'],...(c.teamManage?[['#/invites','Приглашения и код для сайта']]:[])]],
      ['Управление',[...(c.settingsManage||c.manageAll?[['#/studio','Настройки студии']]:[]),['#/promotions','Акции и скидки'],...(c.financeRead||c.financeReport?[['#/analytics','Аналитика']]:[]),...(isOwner()?[['#/residency','Резидентство']]:[]),...(c.permissionManage?[['#/staff','Сотрудники']]:[]),...(c.auditRead?[['#/audit','Журнал действий']]:[]),...(c.settingsManage?[['#/support','Обращения в поддержку']]:[])]],
      ['Настройки и информация',[['#/settings','Настройки'],['#/shifts','Расписание администраторов'],['#/documents','Документы'],['#/help','Помощь']]],
    ];
    container.innerHTML=`<section class="card profile-head"><button type="button" class="avatar-btn" id="avatar-open" aria-label="Фото профиля">${ctx.avatarHtml?ctx.avatarHtml(u,'large'):`<span class="avatar large" aria-hidden="true">${esc(u.name?.[0]||'S')}</span>`}</button><div class="profile-who"><h2>${esc(u.name)}</h2><p class="muted">${esc(u.email)}${u.phone?` · ${esc(u.phone)}`:''}</p><a class="go" href="#/profile-edit">Редактировать</a></div></section>
      ${groups.filter(([,rows])=>rows.length).map(([title,rows])=>`<section class="card row-card"><h2 class="card-label">${esc(title)}</h2>${rows.map(([href,label])=>`<a class="row-link" href="${href}"><span>${esc(label)}</span><span class="chev" aria-hidden="true">›</span></a>`).join('')}</section>`).join('')}
      <div id="profile-error" class="error" hidden></div><button class="secondary logout-bottom" id="logout">Выйти</button>`;
    $('#avatar-open').onclick=()=>ctx.openAvatar?ctx.openAvatar():ctx.navigate('profile-edit');
    $('#logout').onclick=async e=>{e.target.disabled=true;try{await api('/auth/logout',{method:'POST'});ctx.signOut('Вы вышли из аккаунта.');}catch(error){errorBox($('#profile-error'),error);e.target.disabled=false;}};
  }
  function profileEdit(container){
    const u=ctx.session.user;
    const form=`<form id="profile-form"><label>Имя<input name="firstName" required minlength="2" maxlength="50" autocomplete="given-name" value="${esc(String(u.name||'').trim().split(/\s+/)[0]||'')}"></label><label>Фамилия<input name="lastName" maxlength="60" autocomplete="family-name" value="${esc(String(u.name||'').trim().split(/\s+/).slice(1).join(' '))}"></label><label>Телефон<input name="phone" type="tel" inputmode="tel" maxlength="32" autocomplete="tel" value="${esc(u.phone||'')}"${staff?'':' required minlength="10"'}></label><label>Дата рождения<input name="birthDate" type="date" min="1920-01-01" max="${new Date().toISOString().slice(0,10)}" value="${esc(u.birthDate||'')}"></label><label>Электронная почта<input value="${esc(u.email)}" disabled></label><p class="small muted">Почта — ваш логин. Чтобы изменить ее, обратитесь к администратору студии.</p><div id="profile-form-error" class="error" hidden></div><button class="primary" type="submit">Сохранить</button></form>`;
    if(staff)container.innerHTML=`<section class="paper-card narrow-card"><h1>Редактировать профиль</h1>${form}</section>`;else page(container,'Профиль',card(form));
    $('#profile-form').onsubmit=async e=>{e.preventDefault();const f=e.currentTarget;if(f.getAttribute('aria-busy')==='true')return;busy(f,true);clearError($('#profile-form-error'));
      try{const r=await api('/auth/profile',{method:'PATCH',body:{name:[f.elements.firstName.value.trim(),f.elements.lastName.value.trim()].filter(Boolean).join(' '),...(f.elements.phone.value.trim()?{phone:f.elements.phone.value.trim()}:{}),birthDate:f.elements.birthDate.value||''}});Object.assign(ctx.session.user,r.user);ctx.updateIdentity();toast('Профиль сохранен.');ctx.navigate('profile');}
      catch(error){errorBox($('#profile-form-error'),error);}finally{if(f.isConnected)busy(f,false);}};
  }

  // ---- История бронирований и оплат ----
  function history(container){
    let status='upcoming',cursor=null;const alive=guard();
    if(staff)container.innerHTML=`<section class="page-heading"><div><p class="eyebrow">ИСТОРИЯ</p><h1>Мои бронирования</h1></div></section><div class="segmented" role="tablist">${[['upcoming','Предстоящие'],['past','Прошедшие'],['cancelled','Отмененные'],['','Все']].map(([k,l])=>`<button role="tab" data-status="${k}" aria-selected="${k===status}">${l}</button>`).join('')}</div><ul class="booking-rows" id="history-list"></ul><p id="history-status" role="status" class="muted"></p><button class="secondary" id="history-more" hidden>Показать еще</button>`;
    else container.innerHTML=`${container.dataset.tab?'':'<div class="flow">'+back('Мои бронирования','home')+'</div>'}<div class="mybook"><button type="button" class="waiting icebox" id="history-waitlist">${SAND}Лист ожидания</button><div class="bfilter" role="group" aria-label="Состояние бронирований">${[['upcoming','Предстоящие'],['past','Прошедшие'],['cancelled','Отмененные']].map(([k,l])=>`<button type="button" data-status="${k}" aria-pressed="${k===status}">${l}</button>`).join('')}</div><div class="bresults" id="history-list"></div><div id="history-status" role="status"></div><button type="button" class="sbutton" id="history-more" hidden>Показать еще</button></div>`;
    const say=(text,e)=>{const el=$('#history-status');if(staff){el.textContent=text;return;}el.innerHTML=!text?'':e?failed(e):text==='…'?loading():`<div class="bempty icebox">${text}</div>`;$('#mk-retry',el)?.addEventListener('click',()=>load(true));};
    const load=async(reset)=>{if(reset){cursor=null;$('#history-list').innerHTML='';}say(staff?'Загружаем…':'…');
      try{const params=new URLSearchParams({...(status?{status}:{}),...(cursor?{cursor}:{})});const r=await api(scoped(`/my-bookings${params.size?`?${params}`:''}`));if(!alive())return;
        const list=status==='upcoming'?[...r.bookings].sort((a,b)=>a.startsAt.localeCompare(b.startsAt)):r.bookings;
        $('#history-list').insertAdjacentHTML('beforeend',list.map(b=>!staff?bres(b,zone):row(b).replace('</span></span></button>',`</span>${b.subscription&&!b.subscription.returned&&!b.chargeMinor?'':`<span class="small">${money(b.chargeMinor,currency)}</span>`}</span></button>`)).join(''));wireRows($('#history-list'));
        cursor=r.nextCursor;$('#history-more').hidden=!cursor;say($('#history-list').children.length?'':staff?'Бронирований нет.':{upcoming:'Предстоящих бронирований пока нет.',past:'Прошедших бронирований пока нет.',cancelled:'Отмененных бронирований пока нет.'}[status]);}
      catch(e){if(alive())say(e.message,e);}};
    $$('[data-status]').forEach(b=>b.onclick=()=>{status=b.dataset.status;$$('[data-status]').forEach(x=>x.setAttribute(staff?'aria-selected':'aria-pressed',String(x===b)));load(true);});
    $('#history-more').onclick=()=>load(false);load(true);
    // ТЗ 15.11.2026: the trainer's whole waitlist, from «Мои бронирования».
    $('#history-waitlist')?.addEventListener('click',()=>{ctx.waitlistAll=true;location.hash='#/waitlist';});
  }
  function payments(container){
    let cursor=null;const alive=guard();
    page(container,'История оплат',staff?'<ol class="usage-list wallet-entries" id="payments-list"></ol><p id="payments-status" role="status" class="muted"></p><button class="secondary" id="payments-more" hidden>Показать еще</button>':`${card('<div id="payments-list"></div><p id="payments-status" role="status"></p>')}<button type="button" class="sbutton" id="payments-more" hidden>Показать еще</button>`,{note:'Оплаты и возвраты за аренду и абонементы. Движение депозита и кэшбэка — в разделе «Кошелек».',ref:'profile?tab=wallet'});
    const load=async()=>{$('#payments-status').textContent='Загружаем…';
      try{const r=await api(scoped(`/payment-history${cursor?`?cursor=${encodeURIComponent(cursor)}`:''}`));if(!alive())return;
        $('#payments-list').insertAdjacentHTML('beforeend',r.payments.map(p=>!staff?`<div class="solOp"><div class="solPair"><b>${p.entryType==='payment'?'Оплата':'Возврат'} · ${esc(p.kind==='booking'?`аренда ${p.title}`:`абонемент ${p.title}`)}</b><span>${p.entryType==='payment'?'':'+'}${money(p.amountMinor)}</span></div><small>${esc(methodText[p.method]||p.method)}${p.startsAt?` · аренда ${esc(fullDate(p.startsAt,zone))}`:''} · ${esc(fullDate(p.createdAt,zone))}, ${time(p.createdAt,zone)}</small></div>`:`<li><div class="entry-row"><strong>${p.entryType==='payment'?'Оплата':'Возврат'} · ${esc(p.kind==='booking'?`аренда ${p.title}`:`абонемент ${p.title}`)}</strong><span class="${p.entryType==='payment'?'debit':'credit'}">${p.entryType==='payment'?'':'+'}${money(p.amountMinor,currency)}</span></div><div class="small muted">${esc(methodText[p.method]||p.method)}${p.startsAt?` · аренда ${esc(fullDate(p.startsAt,zone))}`:''} · ${esc(fullDate(p.createdAt,zone))}, ${time(p.createdAt,zone)}</div></li>`).join(''));
        cursor=r.nextCursor;$('#payments-more').hidden=!cursor;$('#payments-status').textContent=$('#payments-list').children.length?'':'Оплат пока не было.';}
      catch(e){if(alive())$('#payments-status').textContent=e.message;}};
    $('#payments-more').onclick=load;load();
  }

  // ---- Настройки ----
  function settings(container){
    const standalone=matchMedia('(display-mode: standalone)').matches||navigator.standalone;
const boxed=staff?'paper-card':'icebox solBox',secret=(name,label,attrs)=>staff?`<label>${label}<input name="${name}" ${attrs}></label>`:`<div class="solField"><label for="pw-${name}">${label}</label><input id="pw-${name}" name="${name}" ${attrs}><button type="button" data-peek aria-label="Показать или скрыть пароль">${icon('eye')}</button></div>`;
    page(container,'Настройки',`<div class="${staff?'profile-grid':'mk-stack'}"><section class="${boxed}"><h2>Пароль</h2><p class="muted small">После изменения потребуется войти заново на всех устройствах.</p><form id="password-form">${secret('currentPassword','Текущий пароль','type="password" autocomplete="current-password" required maxlength="128"')}${secret('newPassword','Новый пароль','type="password" autocomplete="new-password" minlength="12" maxlength="128" required')}${secret('confirm','Повторите новый пароль','type="password" autocomplete="new-password" minlength="12" maxlength="128" required')}<p class="small muted">Не менее 12 символов. Используйте уникальный пароль.</p><div id="password-error" class="error" hidden></div><button class="primary" type="submit">Сохранить пароль</button></form></section><section class="${boxed}"><h2>Приложение на телефоне</h2>${standalone?'<p>Приложение уже установлено на этом устройстве.</p>':(g=>`<ol class="steps">${g.steps.map(x=>`<li>${x}</li>`).join('')}</ol>${g.note?`<p class="small muted">${g.note}</p>`:''}${g.apk?`<p><a class="button secondary" href="${g.apk}" download>Скачать приложение для Android (APK)</a></p><p class="small muted">Если телефон спросит, разрешите установку из этого источника.</p>`:''}`)(installGuide(detectBrowser({ua:navigator.userAgent,platform:navigator.platform,touchPoints:navigator.maxTouchPoints})))}<h2 class="spaced">Уведомления на телефоне</h2><div id="push-box"><p role="status" class="small">Проверяем…</p></div></section><section class="${boxed}"><h2>Активные устройства</h2><p class="small muted">Где сейчас выполнен вход в ваш аккаунт.</p><div id="sessions-box"><p role="status" class="small">Загружаем…</p></div></section></div>`);
    $$('[data-peek]',container).forEach(x=>x.onclick=()=>{const i=x.previousElementSibling;i.type=i.type==='password'?'text':'password';});
    renderPush();renderSessions();
    $('#password-form').onsubmit=async e=>{e.preventDefault();const f=e.currentTarget;if(f.elements.newPassword.value!==f.elements.confirm.value){errorBox($('#password-error'),new Error('Новые пароли не совпадают.'));return;}busy(f,true);
      try{await api('/auth/password',{method:'POST',body:{currentPassword:f.elements.currentPassword.value,newPassword:f.elements.newPassword.value}});ctx.signOut('Пароль изменен. Войдите с новым паролем.');}catch(error){errorBox($('#password-error'),error);}finally{if(f.isConnected)busy(f,false);}};
  }

  async function renderSessions(){
    const box=$('#sessions-box');if(!box)return;
    let list;try{list=(await api(scoped('/sessions'))).sessions;}catch(e){box.innerHTML=`<div class="error" role="alert">${esc(e.message)}</div>`;return;}
    if(!box.isConnected)return;
    const when=iso=>new Intl.DateTimeFormat('ru-RU',{day:'numeric',month:'long',hour:'2-digit',minute:'2-digit',timeZone:ctx.config.studio.timezone}).format(new Date(iso));
    const others=list.filter(s=>!s.current).length;
    box.innerHTML=`<ul class="usage-list device-list${staff?'':' mk-devices'}">${[...list].sort((a,b)=>b.current-a.current).map((s,i)=>`<li${!staff&&i>2?' hidden':''}><div class="entry-row"><strong>${esc(s.device)}${s.current?' <span class="badge">это устройство</span>':''}</strong>${s.current?'':`<button class="text-button" type="button" data-session="${esc(s.id)}">Выйти</button>`}</div><div class="small muted">Вход ${esc(when(s.createdAt))} · активность ${esc(when(s.lastSeenAt))}</div></li>`).join('')}</ul>${!staff&&list.length>3?`<button class="text-button" type="button" id="sessions-all">Показать все устройства (${list.length})</button>`:''}${others?`<button class="secondary" type="button" id="sessions-others">Выйти на всех других устройствах (${others})</button>`:''}`;
    const run=async(path,message)=>{try{await api(scoped(path),{method:'POST'});toast(message);renderSessions();}catch(e){toast(e.message);}};
    $$('[data-session]',box).forEach(b=>b.onclick=()=>run(`/sessions/${b.dataset.session}/revoke`,'Устройство отключено.'));
    $('#sessions-all')?.addEventListener('click',e=>{$$('li[hidden]',box).forEach(x=>x.hidden=false);e.currentTarget.remove();});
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
    act('push-on',enablePush,'Уведомления включены.');act('push-off',disablePush,'Уведомления выключены.');act('push-test',testPush,'Отправили — уведомление придет в течение минуты.');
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
    const cashbackFaq=luchiOn?[['Что такое Лучи?',['Лучи — бонусы за завершенные и оплаченные аренды. Их можно потратить в каталоге подарков студии и на привилегии для аренды.','Лучи не сгорают, не обмениваются на деньги и не передаются. Баланс, заказы и правила — в разделе «Лучи».']],['Что с прежним кэшбэком?',['Новый кэшбэк больше не начисляется: вместо него начисляются Лучи.','Накопленный кэшбэк сохраняется, им можно оплатить аренду или абонемент.']]]
      :[['Как работает кэшбэк?',['Кэшбэк — 1% от фактически оплаченной суммы аренды. Он начисляется после завершения занятия.','На часть, оплаченную кэшбэком, новый кэшбэк не начисляется. При возврате денег начисленный за них кэшбэк списывается.','Депозит и кэшбэк хранятся и списываются отдельно.']]];
    const studioFaq=[
        ['Бронирование',[
          ['Как забронировать зал?',['Нажмите «+» внизу экрана, выберите зал, дату, количество клиентов, длительность и свободное время.',`Длительность брони: ${durationsText}.`,'Бронирование подтверждается сразу — стоимость видна до подтверждения.']],
          ['Как отменить бронирование?',['Отмена бесплатна, если до начала занятия осталось 6 часов или больше. Оплаченная сумма возвращается, а списанные часы — на абонемент.','Если до начала меньше 6 часов, удерживается 20% от стоимости аренды. С момента начала стоимость удерживается полностью.','Аренду по часовому абонементу можно отменить бесплатно в любое время до начала: минуты вернутся полностью. После начала минуты не возвращаются.','Точные суммы приложение покажет перед отменой.']],
          ['Как перенести бронирование?',['Изменить время, зал или количество клиентов можно в карточке брони, если до начала осталось 6 часов или больше.','В MAT 1 и MAT 2 количество клиентов можно изменить самому до начала аренды.','Если до начала меньше 6 часов, остальное меняет администратор: при переносе удерживается 20%, а при уважительной причине администратор может перенести без удержания.']],
          ['Что будет, если я не приду?',['Если вы не пришли и не отменили аренду заранее, администратор отмечает неявку.','Время было закреплено за вами, поэтому стоимость аренды не возвращается.']]]],
        ['Оплата, депозит и кэшбэк',[
          ['Как оплатить аренду?',[`Оплатить можно ${online?'онлайн картой или СБП, ':''}с депозита, кэшбэком, абонементом или в студии — наличными, картой или переводом.`,'Способы можно совмещать: кэшбэк и депозит списываются первыми, остаток — другим способом.','Оплату в студии отмечает администратор.']],
          ['Как работает депозит?',['Депозит — ваш баланс в студии для оплаты аренды и абонементов.',online?'Пополнить его можно самостоятельно в разделе «Кошелек» — онлайн картой или СБП — или у администратора.':'Пополнить его можно у администратора студии.','Депозит не уходит в минус: списывается не больше, чем есть на балансе.']],
          ...cashbackFaq]],
        ['Абонементы',[
          ['Как работают абонементы?',['Абонемент — это пакет часов аренды залов одной группы: MAT (MAT 1 и MAT 2), REFORMER 1 или SPLIT REFORMER.','Абонемент действует 60 дней. Срок начинается с первого занятия по абонементу.','Абонемент MAT рассчитан на занятия с 1 клиентом: каждый дополнительный клиент оплачивается отдельно по действующему прайсу SÕL.','Купить абонемент можно в разделе «Абонементы» — кнопка «Купить абонемент».']],
          ['Как списываются часы?',[buffer?`Списывается все время аренды вместе с ${buffer} техническими минутами:`:'Списывается ровно длительность брони — 5 технических минут уже входят в нее:',rules.map(([d,m])=>`${hoursText(d)} — ${hoursText(m)} абонемента;`),'Если вы отменили бронь вовремя, часы возвращаются на абонемент. При поздней отмене часы тоже возвращаются, но удерживается 20% от разовой стоимости аренды.']],
          ['Можно ли заморозить абонемент?',['Да, суммарно до 7 календарных дней — одним или несколькими периодами.','Срок действия продлевается на дни заморозки. Пока абонемент заморожен, им нельзя оплатить новую бронь.','Заморозить нельзя, пока на эти даты есть брони по абонементу: сначала отмените или перенесите их.']]]],
        ['Лист ожидания',[
          ['Что делать, если время занято?',['Выберите занятое время и нажмите «Встать в лист ожидания».','Если место освободится, оно закрепляется за тем, кто записался первым, — вы получите уведомление.','Закрепленное время нужно подтвердить и оплатить как обычную бронь. Если время начала наступит, а вы не подтвердили, заявка закроется без оплаты.']],
          ['Где посмотреть свои заявки?',['В разделе «Календарь» → «Лист ожидания». Там же можно подтвердить закрепленное время, отказаться от него или выйти из очереди.']]]],
        ['Правила студии',[
          ['Что такое 5 технических минут?',buffer?[`После каждого занятия ${buffer} минут отводится на подготовку зала к следующей аренде.`]:['Последние 5 минут каждой брони — на освобождение зала и техническую проверку администратором. Они уже входят в длительность: бронь с 17:30 до 18:30 — это занятие до 18:25 и проверка зала до 18:30.','Пожалуйста, освобождайте зал за 5 минут до окончания бронирования. Следующая аренда может начаться сразу в 18:30.']]]],
        ['Другие вопросы',[
          ['Как связаться со студией?',['Нажмите «Написать администратору» — откроется чат со студией. Администратор поможет с бронированием, оплатой, абонементами и другими вопросами.']]]]
    ];
    const techFaq=[
        ['Как восстановить пароль?',['На экране входа нажмите «Забыли пароль?» и укажите почту — придет ссылка для нового пароля.','Если письмо не пришло, проверьте папку «Спам» или попросите ссылку у администратора студии.']],
        ['Не приходят уведомления',['Откройте «Профиль» → «Настройки» → «Приложение на телефоне» и включите уведомления на этом устройстве.','На iPhone уведомления работают, только если приложение добавлено на экран «Домой».','Проверьте, что уведомления для браузера разрешены в настройках телефона.']],
        ['Приложение не загружается или показывает белый экран',['Проверьте интернет и обновите страницу.','Если не помогло — закройте приложение полностью и откройте снова.','Если проблема повторяется, отправьте обращение ниже: опишите, что делали, и приложите скриншот.']],
        ['Как установить приложение на телефон?',['Откройте «Профиль» → «Настройки» → «Приложение на телефоне» и следуйте подсказке для вашего телефона.']]
    ];
    const body=parts=>parts.map(x=>Array.isArray(x)?`<ul>${x.map(li=>`<li>${esc(li)}</li>`).join('')}</ul>`:`<p>${esc(x)}</p>`).join('');
    const accordion=list=>!staff?card(list.map(([q,a])=>fold(esc(q),body(a))).join('')):`<div class="list-card faq-card">${list.map(([q,a])=>`<details><summary><span>${esc(q)}</span><span class="round-go is-down" aria-hidden="true"></span></summary><div class="faq-answer">${body(a)}</div></details>`).join('')}</div>`;
    const tab=ctx.routeQuery?.get('tab')==='tech'?'tech':'studio';
    page(container,'Помощь',`${!staff?glassTabs([['studio','О студии'],['tech','О приложении']],tab,'help','Тема вопроса'):`<div class="seg seg-wide" role="tablist" id="help-tabs"><a role="tab" href="#" data-help="studio" aria-selected="${tab==='studio'}">О студии</a><a role="tab" href="#" data-help="tech" aria-selected="${tab==='tech'}">О приложении</a></div>`}
      <div id="help-studio"${tab==='studio'?'':' hidden'}><button type="button" class="primary big help-write" id="help-chat">Написать администратору</button>${studioFaq.map(([title,list])=>`<h2 class="help-group">${esc(title)}</h2>${accordion(list)}`).join('')}</div>
      <div id="help-tech"${tab==='tech'?'':' hidden'}>${accordion(techFaq)}
        <section class="${staff?'paper-card':'icebox solBox'} support-card"><h2>Обращение в поддержку</h2><p class="small muted">Опишите, что произошло и что вы делали перед этим. Скриншот поможет разобраться быстрее.</p>
          <form id="support-form"><label>Описание проблемы<textarea name="body" rows="4" maxlength="4000" required minlength="5" placeholder="Например: при оплате брони экран завис"></textarea></label>
            <div class="support-file"><span class="bk-label">Скриншот <span class="optional">необязательно</span></span><label class="button secondary support-pick"><input type="file" name="screenshot" accept="image/png,image/jpeg" class="sr-only">Прикрепить скриншот</label></div><div id="support-preview" class="support-preview" hidden></div>
            <div id="support-error" class="error" hidden></div><button class="primary" type="submit">Отправить обращение</button></form></section></div>`,staff?{note:'Выберите тему вопроса.'}:{});
    $$('[data-help]').forEach(a=>a.onclick=e=>{e.preventDefault();const t=a.dataset.help;$$('[data-help]').forEach(x=>x.setAttribute(staff?'aria-selected':'aria-pressed',String(x===a)));$('#help-studio').hidden=t!=='studio';$('#help-tech').hidden=t!=='tech';});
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
        form.reset();shot=null;$('#support-preview').hidden=true;toast('Обращение отправлено. Мы разберемся и ответим.');}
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
    if(!staff){page(container,'Документы',card(DOCS.map(([id,t])=>`<button type="button" class="solRow" data-doc="${id}"><span>${esc(t)}</span>${arrow()}</button>`).join('')));$$('[data-doc]',container).forEach(b=>b.onclick=()=>openLegal(b.dataset.doc));return;}
    container.innerHTML=`<section class="page-heading"><div><h1>Документы</h1><p class="muted">Правовая информация и условия аренды студии.</p></div></section><nav class="list-card faq-card doc-list" aria-label="Документы">${DOCS.map(([id,t])=>`<a class="doc-row" href="#/document/${id}"><span>${esc(t)}</span><span class="round-go" aria-hidden="true"></span></a>`).join('')}</nav>`;
  }
  const documentPage=(container,id)=>{if(staff)return legalPage(container,id);documents(container);return openLegal(id);};
  // ТЗ 22.12.2026: «Лучи» as a page of its own — from the home card and from notifications.
  function luchi(container){
    if(staff){ctx.navigate('kiosk');return;}
    container.innerHTML=`<div class="flow">${back('Мои лучи','home')}<div id="luchi-host" data-tab="luchi"></div></div>`;
    ctx.luchi.mount($('#luchi-host'),{tab:ctx.routeQuery?.get('tab')||'kiosk',order:ctx.routeQuery?.get('order')});
  }
  return {home,luchi,rooms,profile,profileEdit,history,payments,settings,help,documents,documentPage};
}
