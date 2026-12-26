import {createTemplates} from './templates.js';
import {initPullToRefresh} from './pull-refresh.js';
import {api,scoped,setStudio,onExpired} from './api.js';
import {trainerPicker} from './trainer-picker.js';
import {$,$$,esc,option,toast,errorBox,clearError,busy,modal,closeModal,dateKey,watchPasswords,backButton,avatarHtml,CLOSE_ICON} from './ui.js';
import {openAvatarEditor} from './avatar.js';
import {createCalendar,clearCalendarState} from './calendar.js';
import {createBookingUI,clearDraft} from './bookings.js';
import {createCommunication} from './communication.js';
import {createSubscriptions} from './subscriptions.js';
import {createShifts} from './shifts.js';
import {createWallet} from './wallet.js';
import {createCabinet} from './cabinet.js';
import {createAdmin} from './admin.js';
import {createJournal} from './journal.js';
import {createFinance} from './finance-ui.js';
import {createOwner} from './owner.js';
import {createAnalytics} from './analytics-ui.js';
import {mountAppBanner} from './install.js';
import {createOnline} from './online.js';
import {createClientApp,rememberJoin,rememberRequest} from './client.js';
import {createTrainerClients} from './trainer-clients.js';
import {createTrainerCalendar} from './trainer-calendar.js';
import {createWaitlist} from './waitlist-ui.js';
import {createLuchi} from './luchi-ui.js';
import {createKiosk} from './kiosk-ui.js';
import {createLists} from './lists.js';
import {createResidencyUI} from './residency-ui.js';
import {interceptLegalLinks} from './legal.js';
import {shell,studioMenu,dockIcon,BELL,QR} from './maket.js';
import {WINTER} from './maket-art.js';
import {createHighlights} from './highlights.js';
import {openMyQR} from './my-qr.js';
import {liquidGlass} from './glass.js';
// 13.10.2026: the web font never holds the first paint — a slow fonts server
// would otherwise leave a white screen; the system font shows until it loads.
{const f=document.getElementById('font-css');if(f){if(f.sheet)f.media='all';else f.addEventListener('load',()=>{f.media='all';},{once:true});}}

const app=$('#app');
// ТЗ 25.12.2026: кабинет тренера — по утвержденному макету (html.mk), остальные роли — та же система в sol-theme.css (html.sol).
const look=trainer=>{const c=document.documentElement.classList;c.toggle('mk',trainer);c.toggle('sol',!trainer);};look(false);
liquidGlass();
const ctx={session:null,config:null,trainers:[],view:'calendar'};
let studioInfo=null,studio,calendar,bookingUI,communication,subscriptions,walletUI,cabinet,adminUI,ownerUI,polling=false,bootGeneration=0,clientUI=null;
let lastIdentity='';try{lastIdentity=sessionStorage.getItem('sol-live-identity')||'';}catch{}
function rememberIdentity(id){if(lastIdentity&&lastIdentity!==id){clearDraft();clearCalendarState();}lastIdentity=id;try{sessionStorage.setItem('sol-live-identity',id);}catch{}}
function clearIdentity(){lastIdentity='';clearDraft();clearCalendarState();try{sessionStorage.removeItem('sol-live-identity');}catch{}}
const canInvite=()=>!!ctx.config?.capabilities?.teamManage;
// A section inside a page that is already open: a new history entry without drawing the whole page again.
ctx.pushRoute=href=>{depth++;history.pushState({solDepth:depth},'',href);};
ctx.navigate=view=>{if(location.hash===`#/${view}`)renderRoute();else location.hash=`#/${view}`;};
// 21.10.2026: staff return to the journal of the booking's day, refreshed.
ctx.showDay=b=>{const date=dateKey(b.startsAt,ctx.config.studio.timezone);calendar.state.date=date;ctx.focusDate=date;if(ctx.view==='calendar'&&location.hash==='#/calendar')calendar.mount($('#main'));else ctx.navigate('calendar');};
ctx.revealBooking=b=>{if(!ctx.session)return;ctx.focusDate=dateKey(b.startsAt,ctx.config.studio.timezone);calendar.state.date=ctx.focusDate;if(b.status==='cancelled')calendar.state.showCancelled=true;ctx.navigate(`bookings/${b.id}`);};
ctx.signOut=message=>{clearIdentity();login(message,'info');};
// 12.10.2026: the profile photo — a tap on it opens the editor.
ctx.avatarHtml=(u,size='')=>avatarHtml(u.avatar,u.name,size==='large'?'ava-lg':'');
ctx.openAvatar=()=>openAvatarEditor(ctx,{onChange:()=>{ctx.updateIdentity();if(['profile','client-profile'].includes(ctx.view)||/^#\/profile/.test(location.hash))renderRoute();}});
// Stage 10: a trainer's client has only the client role and its own cabinet.
const roleCodes=session=>(session.membership?.roles||[]).map(r=>typeof r==='string'?r:r.code);
const isClientOnly=session=>{const roles=roleCodes(session);return roles.length>0&&roles.every(r=>r==='client');};
ctx.updateIdentity=()=>{const u=ctx.session.user;$$('.profile-name').forEach(e=>{e.textContent=u.name;});$$('.profile-link .ava').forEach(e=>{e.outerHTML=avatarHtml(u.avatar,u.name);});$('.profile-link')?.setAttribute('aria-label',`Личный кабинет: ${u.name}`);};
const ICONS={chat:'<path d="M5 5.5h14a1.5 1.5 0 0 1 1.5 1.5v8a1.5 1.5 0 0 1-1.5 1.5H10l-4.5 3.5V16.5H5A1.5 1.5 0 0 1 3.5 15V7A1.5 1.5 0 0 1 5 5.5Z"/>',home:'<path d="M4 10.5 12 4l8 6.5"/><path d="M6 9.5V20h12V9.5"/>',calendar:'<rect x="4" y="5.5" width="16" height="14.5" rx="2"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4"/>',plus:'<path d="M12 6v12M6 12h12"/>',bell:'<path d="M6.5 16V11a5.5 5.5 0 0 1 11 0v5l1.5 2h-14Z"/><path d="M10 20.5a2 2 0 0 0 4 0"/>',user:'<circle cx="12" cy="8.5" r="3.5"/><path d="M5 20c1.2-3.6 4-5 7-5s5.8 1.4 7 5"/>',
  team:'<circle cx="9" cy="9" r="3"/><path d="M3.5 19c.9-3 3-4.5 5.5-4.5s4.6 1.5 5.5 4.5"/><circle cx="16.5" cy="8.5" r="2.5"/><path d="M15.5 13.6c2.3-.2 4.2 1.2 5 4"/>',
  wallet:'<rect x="3.5" y="6" width="17" height="13" rx="2"/><path d="M3.5 10h17M15 14.5h2.5"/>'};
// Settings changes (hours, rooms, durations) reach open screens without a reload.
ctx.reloadConfig=async()=>{Object.assign(ctx.config,await api(scoped('/booking-config')));await calendar?.refresh();};
ctx.refresh=async()=>{await (ctx.trainerCalendar||calendar)?.refresh();await communication?.poll();};
ctx.setNotificationCount=count=>{const e=$('#notification-count');if(e){e.textContent=count||'';e.hidden=!count;}};
ctx.setMessageCount=count=>{const e=$('#message-count');if(e){e.textContent=count||'';e.hidden=!count;}};
// 07.10.2026: trainers book through the screens of the new calendar; edits keep the form.
ctx.openBooking=(b,p)=>{if(!b&&ctx.trainerCalendar){ctx.trainerCalendar.wizard(p||{});return;}bookingUI.open(b,p);};
ctx.setNav=view=>$$('[data-nav]').forEach(a=>{a.classList.toggle('active',a.dataset.nav===view);if(a.dataset.nav===view)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current');});
ctx.refreshCounts=()=>communication?.poll();ctx.openDetail=id=>bookingUI.detail(id);ctx.openBlock=(d,r)=>bookingUI.block(d,r);ctx.showBlock=b=>bookingUI.showBlock(b);ctx.startChat=id=>communication.start(id);ctx.openClientChat=id=>communication.openClientChat(id);

async function refreshTrainers(){
  if(!ctx.session||!(ctx.config.capabilities.manageAll||canInvite()))return;
  const userId=ctx.session.user.id,result=await api(scoped('/trainers'));
  if(ctx.session?.user.id!==userId)return;
  if(JSON.stringify(ctx.trainers)===JSON.stringify(result.trainers))return;
  ctx.trainers=result.trainers;
  for(const selector of ['#recovery-form [name="trainerId"]','#new-chat-form [name="trainerId"]','#booking-form [name="trainerId"]','#trainer-filter']){
    const select=$(selector);if(!select)continue;
    const value=select.value,oldLabel=select.selectedOptions[0]?.textContent||'Тренер недоступен',placeholder=[...select.options].find(o=>o.value==='');
    select.innerHTML=(placeholder?option('',placeholder.textContent):'')+ctx.trainers.map(t=>option(t.id,selector.startsWith('#recovery')&&t.email?`${t.name} · ${t.email}`:t.name,t.id===value)).join('')+(value&&!ctx.trainers.some(t=>t.id===value)?option(value,oldLabel,true):'');
    select.value=value;
  }
  const list=$('.trainer-list');
  if(list&&ctx.view==='trainers')list.innerHTML=`<h2>Тренеры студии</h2>${ctx.trainers.length?ctx.trainers.map(t=>`<div><strong>${esc(t.name)}</strong><span class="muted">${esc(t.email||'')}</span></div>`).join(''):'<p class="muted">Тренеры появятся здесь после принятия приглашения.</p>'}`;
}

// The website widget opens #/book?room=…&date=…&duration=…&start=…&r=<registration token>.
const PENDING='sol-pending-booking';
function capturePendingBooking(){
  if(!location.hash.startsWith('#/book'))return;
  const q=new URLSearchParams(location.hash.split('?')[1]||'');
  const pending={roomCode:q.get('room')||'',date:/^\d{4}-\d{2}-\d{2}$/.test(q.get('date')||'')?q.get('date'):'',durationMinutes:Number(q.get('duration'))||0,
    startsAt:Number.isFinite(Date.parse(q.get('start')||''))?new Date(q.get('start')).toISOString():'',clientCount:Math.min(20,Math.max(1,Number(q.get('clients'))||1)),registerToken:/^[A-Za-z0-9_-]{43}$/.test(q.get('r')||'')?q.get('r'):''};
  try{sessionStorage.setItem(PENDING,JSON.stringify(pending));}catch{}
  history.replaceState(null,'',`${location.pathname}#/calendar`);
}
function pendingBooking(){try{return JSON.parse(sessionStorage.getItem(PENDING)||'null');}catch{return null;}}
function openPendingBooking(){
  const p=pendingBooking();if(!p)return;try{sessionStorage.removeItem(PENDING);}catch{}
  if(!ctx.config.rooms.some(r=>r.active&&r.code===p.roomCode))return;
  ctx.openBooking(null,{roomCode:p.roomCode,date:p.date,durationMinutes:p.durationMinutes,startsAt:p.startsAt,clientCount:p.clientCount||1});
}

async function boot(){
  const gen=++bootGeneration;capturePendingBooking();
  try {const result=await api('/public/studio',{quietAuth:true});if(gen!==bootGeneration)return;studio=result.studio;studioInfo=result;setStudio(studio.id);
    if(location.hash.startsWith('#/invite/'))return invitation(location.hash.slice(9));
    if(location.hash.startsWith('#/register/'))return registration(location.hash.slice(11));
    if(location.hash.startsWith('#/confirm/'))return confirmSignup(location.hash.slice(10));
    if(location.hash==='#/signup')return signupPage();
    try {const r=await api(scoped('/session'),{quietAuth:true});if(gen!==bootGeneration)return;await signedIn(r.session);}
    catch(e){if(e.status===401||e.status===403){if(location.hash.startsWith('#/join/'))joinPage(location.hash.slice(7));else if(location.hash.startsWith('#/trainer/'))requestPage(location.hash.slice(10));else login();}else throw e;}
  }catch(e){if(gen!==bootGeneration)return;app.innerHTML=`<main id="main" class="boot"><div class="wordmark"><img src="/sol-stand/icons/sol-logo.svg" alt="SÕL"></div><h1>Не удалось подключиться</h1><p class="error" role="alert">${esc(e.message)}</p><button id="boot-retry" class="primary">Повторить</button></main>`;$('#boot-retry').onclick=boot;}
}
function login(message='',tone='error'){
  ctx.session=null;ctx.clientMode=false;clientUI=null;polling=false;closeModal();look(false);
  // 20.10.2026: one minimal sign-in screen for everybody.
  app.innerHTML=`<main id="main" class="auth-layout auth-min">${WINTER}<section class="auth-form-area"><a class="wordmark" href="#/calendar" aria-label="SÕL — главная"><img src="/sol-stand/icons/sol-logo.svg" alt=""></a><div class="auth-copy"><h1>Вход</h1>${message&&tone!=='error'?`<div class="success-message" role="status">${esc(message)}</div>`:''}<form id="login-form"><label>Электронная почта или телефон<input name="email" type="text" autocomplete="username" autocapitalize="none" autocorrect="off" spellcheck="false" required maxlength="254" placeholder="you@example.com"></label><label>Пароль<input name="password" type="password" autocomplete="current-password" required maxlength="128"></label><div class="forgot-row"><button type="button" class="text-button" id="forgot-password">Забыли пароль?</button></div><div id="login-error" class="error" ${message&&tone==='error'?'role="alert"':'hidden'}>${tone==='error'?esc(message):''}</div><button class="primary auth-submit" type="submit">Войти</button></form>${pendingBooking()?.registerToken?`<p class="small register-offer">Впервые в студии? <a href="#/register/${esc(pendingBooking().registerToken)}">Зарегистрироваться</a> — после регистрации выбранное время откроется для брони.</p>`:''}${studioInfo?.passwordReset?'<p class="auth-signup">Вы тренер и у вас нет ссылки? <a href="#/signup">Зарегистрироваться</a></p>':''}<p class="auth-hint auth-hint-small muted">Первый вход? Используйте персональную ссылку из приглашения</p></div></section></main>`;
  $('#forgot-password').onclick=()=>{
    if(!studioInfo?.passwordReset){modal('Восстановление пароля','<p>Напишите или позвоните администратору студии и попросите ссылку для восстановления пароля.</p><p class="muted">По ссылке вы зададите новый пароль, все старые входы на других устройствах будут завершены. Ссылка одноразовая и действует ограниченное время.</p><div class="dialog-footer"><button class="primary" type="button" id="forgot-ok">Понятно</button></div>');$('#forgot-ok').onclick=closeModal;return;}
    // Stage 9: a one-hour link to the account's e-mail.
    modal('Восстановление пароля',`<form id="reset-form"><p class="muted">Укажите почту или телефон от аккаунта — пришлем на почту ссылку для нового пароля.</p><label>Электронная почта или телефон<input name="login" type="text" autocomplete="username" autocapitalize="none" required maxlength="254" value="${esc($('#login-form')?.elements.email.value.trim()||'')}"></label><div id="reset-error" class="error" hidden></div><div class="dialog-footer"><button class="primary" type="submit">Отправить ссылку</button></div></form>`);
    $('#reset-form').onsubmit=async e=>{e.preventDefault();const f=e.currentTarget;busy(f,true);clearError($('#reset-error'));
      try{await api('/auth/password-reset',{method:'POST',body:{login:f.elements.login.value.trim()},quietAuth:true});
        $('#dialog-body').innerHTML='<div class="dialog-head shead"><h2 id="dialog-title">Проверьте почту</h2><button type="button" class="icon-button close-btn sbutton" aria-label="Закрыть" data-close>'+CLOSE_ICON+'</button></div><p>Если аккаунт с такими данными есть, мы отправили письмо со ссылкой. Она действует 1 час.</p><p class="muted small">Письмо не пришло за несколько минут — загляните в «Спам» или попросите ссылку у администратора студии.</p><div class="dialog-footer"><button class="primary" type="button" data-close>Понятно</button></div>';
        $$('[data-close]',$('#dialog-body')).forEach(b=>b.onclick=closeModal);}
      catch(error){errorBox($('#reset-error'),error);}finally{if(f.isConnected)busy(f,false);}};
  };
  $('#login-form').onsubmit=async e=>{e.preventDefault();const form=e.currentTarget;if(form.getAttribute('aria-busy')==='true')return;busy(form,true,'Входим…');clearError($('#login-error'));try{const result=await api('/auth/login',{method:'POST',body:{login:form.elements.email.value.trim(),password:form.elements.password.value,studioId:studio.id},quietAuth:true});await signedIn(result.session);}catch(error){if(form.isConnected)errorBox($('#login-error'),error);}finally{if(form.isConnected)busy(form,false);}};
}
// The initial owner receives a generated password and must replace it first.
function requirePasswordChange(session){
  ctx.session=null;ctx.clientMode=false;clientUI=null;polling=false;closeModal();look(false);
  app.innerHTML=`<main id="main" class="invite-layout"><div class="wordmark"><img src="/sol-stand/icons/sol-logo.svg" alt="SÕL"></div><div class="paper-card"><p class="eyebrow">БЕЗОПАСНОСТЬ</p><h1>Замените временный пароль</h1><p class="muted">${esc(session.user.name)} · ${esc(session.user.email)}. Вы вошли с паролем, выданным при установке. Придумайте собственный — после этого откроется студия.</p><form id="first-password-form"><label>Временный пароль<input name="currentPassword" type="password" autocomplete="current-password" required maxlength="128"></label><label>Новый пароль<input name="newPassword" type="password" autocomplete="new-password" minlength="12" maxlength="128" required></label><label>Повторите новый пароль<input name="confirm" type="password" autocomplete="new-password" minlength="12" maxlength="128" required></label><p class="small muted">Не менее 12 символов. Не используйте пароль от других сервисов.</p><div id="first-password-error" class="error" hidden></div><button class="primary" type="submit">Сохранить пароль</button></form></div></main>`;
  $('#first-password-form').onsubmit=async e=>{e.preventDefault();const f=e.currentTarget;if(f.getAttribute('aria-busy')==='true')return;clearError($('#first-password-error'));
    if(f.elements.newPassword.value!==f.elements.confirm.value){errorBox($('#first-password-error'),new Error('Новые пароли не совпадают.'));return;}
    if(f.elements.newPassword.value===f.elements.currentPassword.value){errorBox($('#first-password-error'),new Error('Новый пароль должен отличаться от временного.'));return;}
    busy(f,true);try{await api('/auth/password',{method:'POST',body:{currentPassword:f.elements.currentPassword.value,newPassword:f.elements.newPassword.value},quietAuth:true});clearIdentity();login('Пароль сохранен. Войдите с новым паролем.','success');}
    catch(error){errorBox($('#first-password-error'),error);}finally{if(f.isConnected)busy(f,false);}};
}
async function signedIn(session){
  if(session.user.passwordChangeRequired){requirePasswordChange(session);return;}
  ctx.studio=studio;
  if(isClientOnly(session)){
    const code=location.hash.match(/^#\/join\/([A-Za-z0-9]{10,16})/)?.[1];if(code){rememberJoin(code);history.replaceState(null,'',`${location.pathname}#/my-trainers`);}
    const wanted=location.hash.match(/^#\/trainer\/([0-9a-f-]{36})$/i)?.[1];if(wanted){rememberRequest(wanted);history.replaceState(null,'',`${location.pathname}#/my-trainers`);}
    rememberIdentity(session.user.id);Object.assign(ctx,{session,config:null,trainers:[],clientMode:true});clientUI=createClientApp(ctx);await clientUI.mount(app);updateNetwork();return;
  }
  ctx.clientMode=false;clientUI=null;
  const config=await api(scoped('/booking-config'),{quietAuth:true});
  let trainers=[];if(config.capabilities.manageAll||session.membership.roles.some(r=>(typeof r==='string'?r:r.code)==='owner')){trainers=(await api(scoped('/trainers'),{quietAuth:true})).trainers;}else trainers=[session.user];
  rememberIdentity(session.user.id);Object.assign(ctx,{session,config,trainers});
  ctx.journal=createJournal(ctx);calendar=createCalendar(ctx);bookingUI=createBookingUI(ctx);communication=createCommunication(ctx);subscriptions=ctx.subscriptionsUI=createSubscriptions(ctx);walletUI=ctx.walletUI=createWallet(ctx);ctx.online=createOnline(ctx);cabinet=createCabinet(ctx);adminUI=createAdmin(ctx);ctx.residencyUI=createResidencyUI(ctx);ownerUI=createOwner(ctx);ctx.templates=createTemplates(ctx);ctx.trainerClients=createTrainerClients(ctx);ctx.trainerCalendar=config.capabilities.manageAll?null:createTrainerCalendar(ctx);ctx.waitlist=createWaitlist(ctx);ctx.lists=createLists(ctx);ctx.kiosk=config.capabilities.manageAll?createKiosk(ctx):null;ctx.luchi=config.capabilities.manageAll?null:createLuchi({role:'trainer',zone:config.studio.timezone,currency:config.currencyCode,openBooking:id=>ctx.openDetail(id)});
  const staff=!!config.capabilities.manageAll,icon=name=>`<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${ICONS[name]}</svg>`;
  // 07.10.2026: the trainer's navigation is Главная, Календарь, Чат, Профиль (notifications — the bell on Главная).
  // 20.10.2026: staff get the same fixed bottom menu — Главная, Календарь,
  // Тренеры, Платежи, Чат; notifications and the profile sit top right.
  look(!staff);ctx.highlights=createHighlights(ctx);
  if(staff){
  const nav=`<a href="#/home" data-nav="home" aria-label="Главная">${dockIcon('home')}<span class="dock-label">Главная</span></a><a href="#/trainers" data-nav="trainers" aria-label="Тренер">${dockIcon('team')}<span class="dock-label">Тренер</span></a><a href="#/calendar" data-nav="calendar" class="nav-main" aria-label="Календарь">${dockIcon('calendar')}<span class="dock-label">Календарь</span></a><a href="#/messages" data-nav="messages" aria-label="Чат">${dockIcon('chat')}<span class="dock-label">Чат</span><span id="message-count" class="counter" hidden></span></a><a href="#/profile" data-nav="profile" aria-label="Профиль">${dockIcon('user')}<span class="dock-label">Профиль</span></a>`;
  app.innerHTML=`<div class="app-shell staff-shell">${WINTER}<header class="app-header"><a class="wordmark" href="#/home" aria-label="SÕL — главная"><img src="/sol-stand/icons/sol-logo.svg" alt=""></a><span class="studio-label">${esc(studio.name)}<small>Пространство движения</small></span><nav aria-label="Основная навигация">${nav}</nav><a href="#/notifications" class="header-bell" data-nav="notifications" aria-label="Уведомления">${icon('bell')}<span id="notification-count" class="counter" hidden></span></a></header><div id="network-banner" class="network-banner" role="status" hidden></div><div id="app-banner" class="app-banner" role="region" aria-label="Подсказка" hidden></div><main id="main" class="main-content"></main><footer class="app-footer"><span>SÕL · Пространство для независимых тренеров</span></footer></div>`;
  }else{
    const tab=(view,k,label,more='')=>`<a href="#/${view}" data-nav="${view}" aria-label="${label}">${dockIcon(k)}${more}</a>`;
    app.innerHTML=shell({studio:studioMenu(),actions:`<a class="roundGlass" href="#/notifications" aria-label="Уведомления">${BELL}<span id="notification-count" class="counter" hidden></span></a><button type="button" id="my-qr" aria-label="Мой QR-код">${QR}</button>`,
      nav:`${tab('home','home','Главная')}${tab('calendar','calendar','Календарь')}<button type="button" id="nav-book" class="plus" aria-label="Забронировать зал">${dockIcon('plus')}</button>${tab('messages','chat','Чат','<span id="message-count" class="counter" hidden></span>')}${tab('profile','user','Профиль')}`});
    $('#my-qr').onclick=()=>openMyQR(ctx);const menu=$('#studio');$('[data-studio-close]').onclick=()=>{menu.open=false;};
  }
  $('#nav-book')?.addEventListener('click',()=>ctx.openBooking(null,ctx.view==='calendar'&&ctx.calendarDate?{date:ctx.calendarDate}:{}));
  renderRoute();updateNetwork();poll();openPendingBooking();mountAppBanner();
}
function renderRoute(){
  if(!ctx.session){if(studio&&location.hash==='#/signup')signupPage();else if(studio&&location.hash.startsWith('#/confirm/'))confirmSignup(location.hash.slice(10));else if(studio&&location.hash.startsWith('#/invite/'))invitation(location.hash.slice(9));else if(studio&&location.hash.startsWith('#/register/'))registration(location.hash.slice(11));else if(studio&&location.hash.startsWith('#/join/'))joinPage(location.hash.slice(7));else if(studio&&location.hash.startsWith('#/trainer/'))requestPage(location.hash.slice(10));return;}
  if(ctx.clientMode){const code=location.hash.match(/^#\/join\/([A-Za-z0-9]{10,16})/)?.[1];if(code){rememberJoin(code);history.replaceState(null,'',`${location.pathname}#/my-trainers`);clientUI.mount(app);return;}const wanted=location.hash.match(/^#\/trainer\/([0-9a-f-]{36})$/i)?.[1];if(wanted){rememberRequest(wanted);history.replaceState(null,'',`${location.pathname}#/my-trainers`);clientUI.mount(app);return;}clientUI.render();return;}
  const route=location.hash.replace(/^#\//,'')||'home';
  if(route.startsWith('trainer/')){$('#main').innerHTML='<div class="empty-state"><h1>Заявка тренеру — для клиентов</h1><p class="muted">Вы вошли как сотрудник или тренер студии. Чтобы отправить заявку как клиент, откройте анкету в другом браузере или выйдите из аккаунта.</p><a class="button primary" href="#/home">На главную</a></div>';return;}
  if(route.startsWith('join/')){$('#main').innerHTML='<div class="empty-state"><h1>Это ссылка для клиентов тренера</h1><p class="muted">Вы вошли как сотрудник или тренер студии. Чтобы присоединиться как клиент, откройте ссылку в другом браузере или выйдите из аккаунта.</p><a class="button primary" href="#/home">На главную</a></div>';return;}
  if(route.startsWith('invite/')){invitation(route.slice(7));return;}
  if(route.startsWith('register/')){registration(route.slice(9));return;}
  // 21.10.2026: pages may carry parameters (#/occupancy?from=…&to=…).
  ctx.routeQuery=new URLSearchParams(route.split('?')[1]||'');
  const studioClientMatch=route.match(/^studio-clients\/([0-9a-f-]{36})$/);const match=route.match(/^bookings\/([a-zA-Z0-9-]+)(?:\?.*)?$/),chatMatch=route.match(/^chat\/([a-zA-Z0-9-]+)$/);const payMatch=route.match(/^pay\/([0-9a-f-]{36})$/);const roomMatch=route.match(/^rooms(?:\/([A-Z0-9_]+))?$/),trainerMatch=route.match(/^trainers\/([0-9a-f-]{36})(\/(?:new|debt|deposit|cashback|upcoming|documents))?$/),docMatch=route.match(/^document\/([a-z-]+)$/),clientMatch=route.match(/^clients\/([0-9a-f-]{36})$/),waitMatch=route.match(/^waitlist\/([0-9a-f-]{36})$/);const view=docMatch?'documents':payMatch?'pay':match?'calendar':chatMatch?'chat':clientMatch?'clients':waitMatch?'waitlist':roomMatch?'rooms':trainerMatch?'trainers':['home','calendar','messages','notifications','luchi','kiosk','profile','profile-edit','trainers','invites','finance','audit','staff','subscriptions','wallet','history','payments','settings','help','documents','studio','promotions','analytics','clients','anketa','waitlist','day-bookings','training-payments','debts','support','occupancy','shifts','money','shift-close','revenue','finances','keys','refunds','waitlist-ready','new-trainers','supplies','discounts','residency','presale','highlights','preview'].includes(route.split('?')[0])?route.split('?')[0]:'home';
  ctx.view=view;const navView=view==='chat'?'messages':!ctx.config.capabilities.manageAll?({waitlist:'calendar',rooms:'home',history:'home',luchi:'home',highlights:'home',notifications:'home',presale:'home',subscriptions:'home',payments:'profile',wallet:'profile',clients:'profile',preview:'profile',documents:'profile',settings:'profile',help:'profile','profile-edit':'profile'}[view]||view):view;$$('[data-nav]').forEach(a=>{a.classList.toggle('active',a.dataset.nav===navView);if(a.dataset.nav===navView)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current');});
  const main=$('#main');closeModal();
  // 08.10.2026: every screen opens from the top.
  window.scrollTo(0,0);
  if(view==='calendar'){if(ctx.trainerCalendar)ctx.trainerCalendar.mount(main);else calendar.mount(main);}else if(view==='messages')communication.mount(main);else if(view==='chat')communication.conversation(main,chatMatch[1]);else if(view==='notifications')communication.notificationsMount(main);else if(view==='luchi')cabinet.luchi(main);else if(view==='kiosk'&&ctx.kiosk)ctx.kiosk.page(main,{tab:ctx.routeQuery.get('tab')||'orders',order:ctx.routeQuery.get('order')});else if(view==='kiosk')ctx.navigate('luchi');else if(view==='profile')cabinet.profile(main);else if(view==='profile-edit')cabinet.profileEdit(main);else if(view==='home'){if(ctx.config.capabilities.manageAll)adminUI.home(main);else cabinet.home(main);}else if(view==='finance')adminUI.finance(main);else if(view==='audit')adminUI.audit(main);else if(view==='support')adminUI.support(main);else if(view==='staff')adminUI.staff(main);else if(view==='invites')trainers(main);else if(view==='rooms')cabinet.rooms(main,roomMatch[1]);else if(view==='history')cabinet.history(main);else if(view==='payments')cabinet.payments(main);else if(view==='settings')cabinet.settings(main);else if(view==='help')cabinet.help(main);else if(view==='documents'){if(docMatch)cabinet.documentPage(main,docMatch[1]);else cabinet.documents(main);}else if(view==='trainers'){if(trainerMatch?.[2]==='/new')adminUI.trainerCard(main,trainerMatch[1]);else if(trainerMatch?.[2]==='/documents')adminUI.trainerCard(main,trainerMatch[1],'documents');else if(trainerMatch?.[2])adminUI.trainerSection(main,trainerMatch[1],trainerMatch[2].slice(1));else if(trainerMatch)adminUI.trainerCard(main,trainerMatch[1]);else adminUI.trainers(main);}else if(view==='subscriptions')subscriptions.mount(main);else if(view==='wallet')walletUI.mount(main);else if(view==='pay')ctx.online.returnPage(main,payMatch[1]);else if(view==='studio')ownerUI.settings(main);else if(view==='promotions')ownerUI.promotions(main);else if(['money','shift-close','revenue','finances'].includes(view)&&ctx.config.capabilities.manageAll){if(!ctx.financeUI)ctx.financeUI=createFinance(ctx);({money:ctx.financeUI.moneyPage,'shift-close':ctx.financeUI.shiftPage,revenue:ctx.financeUI.revenuePage,finances:ctx.financeUI.section})[view](main);}else if(view==='keys'&&ctx.config.capabilities.manageAll)adminUI.keysPage(main);else if(view==='shifts'){if(!ctx.shiftsUI)ctx.shiftsUI=createShifts(ctx);ctx.shiftsUI.mount(main);}else if(view==='analytics'){if(ctx.config.capabilities.financeReport){if(!ctx.analyticsUI)ctx.analyticsUI=createAnalytics(ctx);ctx.analyticsUI.mount(main);}else ownerUI.analytics(main);}else if(view==='clients'){if(clientMatch)ctx.trainerClients.card(main,clientMatch[1]);else ctx.trainerClients.page(main);}else if(view==='anketa')ctx.trainerClients.anketa(main);else if(view==='studio-clients'){if(studioClientMatch)adminUI.studioClientCard(main,studioClientMatch[1]);else adminUI.studioClients(main);}else if(view==='templates')ctx.templates.mine(main);else if(view==='reply-templates')ctx.templates.team(main);else if(view==='day-bookings')adminUI.dayBookings(main);else if(view==='training-payments')adminUI.trainingPayments(main);else if(view==='debts')adminUI.debtsPage(main);else if(['refunds','waitlist-ready','new-trainers','supplies','discounts'].includes(view)&&ctx.config.capabilities.manageAll)({refunds:adminUI.refundsPage,'waitlist-ready':adminUI.waitlistReady,'new-trainers':adminUI.newTrainersPage,supplies:ctx.lists.suppliesPage,discounts:ctx.lists.discountsPage})[view](main);else if(view==='occupancy')adminUI.occupancyPage(main);else if(view==='residency')ctx.residencyUI.section(main);else if(view==='presale')ctx.residencyUI.presale(main);else if(view==='highlights')ctx.highlights.page(main);else if(view==='preview')ctx.trainerClients.preview(main);else if(view==='waitlist'){const focus=waitMatch?.[1]||null;if(!ctx.config.capabilities.manageAll&&ctx.trainerCalendar)ctx.trainerCalendar.mount(main,{tab:'waitlist',focus});else ctx.waitlist.staffPage(main,{focus});}
  if(match)bookingUI.detail(match[1]);if(['trainers','invites','messages'].includes(view))refreshTrainers().catch(()=>{});
}
// 13.10.2026: while the server does not answer, polls back off up to a minute.
let pollFailures=0,pollPauseUntil=0;
async function poll(){if(polling||!ctx.session||document.hidden||Date.now()<pollPauseUntil)return;polling=true;try{const sessionResult=await api(scoped('/session'));pollFailures=0;pollPauseUntil=0;if(!ctx.session)return;updateNetwork();if(sessionResult.session.user.id!==ctx.session.user.id){await signedIn(sessionResult.session);return;}if(ctx.clientMode){await clientUI?.poll();return;}await Promise.allSettled([ctx.view==='calendar'?(ctx.trainerCalendar||calendar).refresh():Promise.resolve(),communication.poll(),refreshTrainers()]);}catch(error){pollFailures++;pollPauseUntil=Date.now()+Math.min(60000,5000*2**pollFailures);const banner=$('#network-banner');if(banner&&ctx.session){banner.hidden=false;banner.textContent='Не удалось обновить данные. Расписание может быть устаревшим. Повторим подключение автоматически.';}}finally{polling=false;}}
function updateNetwork(){const b=$('#network-banner');if(b){b.hidden=navigator.onLine;if(!b.textContent)b.textContent='Нет подключения. Показанные данные могут быть устаревшими. Запись и отправка сообщений возобновятся после подключения.';}$$('form button[type=submit],#unblock,#logout').forEach(el=>{if(!navigator.onLine){if(el.dataset.offlineDisabled===undefined)el.dataset.offlineDisabled=String(el.disabled);el.disabled=true;}else if(el.dataset.offlineDisabled!==undefined){el.disabled=el.id==='confirm-booking'?false:el.dataset.offlineDisabled==='true';delete el.dataset.offlineDisabled;}});}
function trainers(container){
  if(!canInvite()){container.innerHTML='<div class="empty-state"><h1>Недостаточно прав</h1><p>Приглашениями управляет владелец студии.</p></div>';return;}
  container.innerHTML=`<section class="page-heading"><div><p class="eyebrow">КОМАНДА СТУДИИ</p><h1>Приглашения и код для сайта</h1><p class="muted">Добавляйте тренеров и давайте им безопасный доступ к аренде залов.</p></div></section><div class="profile-grid"><section class="paper-card"><h2>Добавить тренера</h2><p class="muted small">Создайте персональное приглашение по имени и почте или подготовьте общую ссылку для самостоятельной регистрации.</p><form id="invite-form"><label>Имя<input name="name" required minlength="2" maxlength="100" autocomplete="name"></label><label>Электронная почта<input name="email" type="email" required maxlength="254" autocomplete="email"></label><div id="invite-error" class="error" hidden></div><button class="primary" type="submit">Создать персональное приглашение</button></form><div class="form-divider" aria-hidden="true"></div><button class="secondary" id="registration-link" type="button">Создать ссылку для регистрации</button><p class="small muted">Ссылка действует 30 дней и рассчитана на 100 регистраций. При создании новой старая закрывается.</p></section><section class="paper-card"><h2>Доступ к аккаунту</h2><p class="muted small">Если тренер забыл пароль, создайте персональную ссылку восстановления.</p><form id="recovery-form"><div class="bk-section" id="recovery-trainer-field"><span class="bk-label">Тренер</span><select name="trainerId" hidden>${option('','Выберите тренера')}${ctx.trainers.map(t=>option(t.id,`${t.name}${t.email?` · ${t.email}`:''}`)).join('')}</select><div id="recovery-trainer"></div></div><div id="recovery-error" class="error" hidden></div><button class="secondary" type="submit">Создать ссылку восстановления</button></form></section></div><section class="paper-card widget-card"><h2>Онлайн-запись на сайте</h2><p class="muted small">Виджет показывает залы, свободное время и цены. По клику тренер входит или регистрируется — выбранное время сразу откроется для брони. Ссылку можно поставить и на кнопку «Записаться» на сайте.</p><button class="secondary" id="widget-link" type="button">Получить код для сайта</button><p class="small muted">Новый код отключает регистрацию через предыдущий. Показ свободного времени продолжит работать.</p><div id="widget-error" class="error" hidden></div><div id="widget-result" hidden></div></section><section id="invitation-result" class="paper-card invitation-result" hidden></section><section class="paper-card trainer-list"><h2>Тренеры студии</h2>${ctx.trainers.length?ctx.trainers.map(t=>`<div><strong>${esc(t.name)}</strong><span class="muted">${esc(t.email||'')}</span></div>`).join(''):'<p class="muted">Тренеры появятся здесь после регистрации или принятия приглашения.</p>'}</section>`;
  const showLink=(result,title,description)=>{const target=$('#invitation-result');target.hidden=false;target.innerHTML=`<h2>${esc(title)}</h2><p>${esc(description)} Ссылка действует до ${esc(new Intl.DateTimeFormat('ru-RU',{dateStyle:'medium',timeStyle:'short',timeZone:ctx.config.studio.timezone}).format(new Date(result.expiresAt)))}.</p><label>Ссылка<input id="invitation-url" type="text" readonly value="${esc(result.url)}"></label><button id="copy-invitation" class="secondary">Скопировать ссылку</button>`;$('#copy-invitation').onclick=async()=>{try{await navigator.clipboard.writeText(result.url);toast('Ссылка скопирована.');}catch{$('#invitation-url').select();toast('Скопируйте выделенную ссылку.');}};target.scrollIntoView({block:'nearest',behavior:'smooth'});};
  const recoverySelect=$('#recovery-form [name="trainerId"]');
  trainerPicker($('#recovery-trainer'),{trainers:ctx.trainers,onChange:id=>{recoverySelect.value=id;}});
  for(const kind of ['invite','recovery'])$(`#${kind}-form`).onsubmit=async e=>{e.preventDefault();const f=e.currentTarget;if(kind==='recovery'&&!f.elements.trainerId.value){errorBox($('#recovery-error'),'Выберите тренера — по имени или 4 цифрам телефона.');return;}busy(f,true);clearError($(`#${kind}-error`));try{const result=await api(scoped(kind==='invite'?'/invitations':`/trainers/${f.elements.trainerId.value}/recovery`),{method:'POST',body:kind==='invite'?{name:f.elements.name.value.trim(),email:f.elements.email.value.trim()}:{}});showLink(result,kind==='invite'?'Персональное приглашение готово':'Ссылка восстановления готова',kind==='invite'?'Передайте ее только этому тренеру. Отправка сообщения не выполнялась.':'Передайте ссылку только владельцу этого аккаунта. Отправка сообщения не выполнялась.');}catch(error){errorBox($(`#${kind}-error`),error);}finally{if(f.isConnected)busy(f,false);}};
  $('#widget-link').onclick=async e=>{const button=e.currentTarget;button.disabled=true;clearError($('#widget-error'));try{const r=await api(scoped('/widget-link'),{method:'POST',body:{}});const target=$('#widget-result');target.hidden=false;
    target.innerHTML=`<label>Код для вставки на сайт<textarea id="widget-embed" readonly rows="4">${esc(r.embedCode)}</textarea></label><div class="action-row"><button class="secondary" type="button" data-copy="widget-embed">Скопировать код</button><a class="button secondary" href="${esc(new URL(r.widgetUrl).pathname)}">Открыть виджет</a></div><label>Ссылка на виджет (для кнопки «Записаться»)<input id="widget-url" readonly value="${esc(r.widgetUrl)}"></label><button class="secondary" type="button" data-copy="widget-url">Скопировать ссылку</button>`;
    for(const copy of $$('[data-copy]',target))copy.onclick=async()=>{const field=$('#'+copy.dataset.copy);try{await navigator.clipboard.writeText(field.value);toast('Скопировано.');}catch{field.select();toast('Скопируйте выделенный текст.');}};
  }catch(error){errorBox($('#widget-error'),error);}finally{button.disabled=false;}};
  $('#registration-link').onclick=async e=>{e.preventDefault();e.disabled=true;clearError($('#invite-error'));try{const result=await api(scoped('/registration-links'),{method:'POST',body:{}});showLink(result,'Ссылка для самостоятельной регистрации готова','Передайте ее тренерам через сайт, соцсети или мессенджер. По ссылке тренер создаст собственный аккаунт с ролью тренера.');}catch(error){errorBox($('#invite-error'),error);e.disabled=false;}};
}
async function invitation(token){
  ctx.session=null;closeModal();app.innerHTML='<main id="main" class="invite-layout"><div class="wordmark"><img src="/sol-stand/icons/sol-logo.svg" alt="SÕL"></div><div class="paper-card" id="invite-content"><p role="status">Проверяем персональную ссылку…</p></div></main>';
  const host=$('#invite-content');
  if(!/^[A-Za-z0-9_-]{20,200}$/.test(token)){host.innerHTML='<h1>Ссылка недействительна</h1><p>Попросите администратора выдать новую ссылку.</p><a class="primary button" href="#/calendar">К входу</a>';return;}
  try{const r=await api(`/invitations/${encodeURIComponent(token)}`,{quietAuth:true});if(!host.isConnected)return;const personal=['invitation','staff_invitation'].includes(r.purpose),staffInvite=r.purpose==='staff_invitation';
    // 20.10.2026: «СОЗДАНИЕ АККАУНТА»; the e-mail is shown, not edited. The
    // offer and booking rules are for trainers who rent rooms, not for staff.
    const docs=staffInvite?'<a href="/sol-stand/legal.html#agreement">Пользовательское соглашение</a>':'<a href="/sol-stand/legal.html#agreement">Пользовательское соглашение</a>, <a href="/sol-stand/legal.html#offer">Публичную оферту</a> и <a href="/sol-stand/legal.html#booking-rules">Правила бронирования</a>';
    host.innerHTML=`<p class="eyebrow">${personal?'СОЗДАНИЕ АККАУНТА':'ВОССТАНОВЛЕНИЕ ДОСТУПА'}</p><h1>${personal?`${esc(r.name)}, придумайте пароль`:'Установите пароль'}</h1>${r.email?`<div class="account-line"><span class="small muted">Ваш аккаунт</span><strong>${esc(r.email)}</strong></div>`:''}<form id="accept-invite-form" class="compact-form">${personal?(r.phoneRequired?`<label>Имя<input name="firstName" value="${esc(String(r.name||'').trim().split(/\s+/)[0]||'')}" minlength="2" maxlength="60" autocomplete="given-name" required></label><label>Фамилия <span class="optional">необязательно</span><input name="lastName" value="${esc(String(r.name||'').trim().split(/\s+/).slice(1).join(' '))}" maxlength="60" autocomplete="family-name"></label>`:`<label>Имя<input name="name" value="${esc(r.name)}" minlength="2" maxlength="100" autocomplete="name" required></label>`):''}${r.emailRequired?'<label>Электронная почта<input name="email" type="email" autocomplete="email" maxlength="254" required><span class="small muted field-hint">По ней вы будете входить в приложение.</span></label>':''}${r.phoneRequired?`<label>Номер телефона<input name="phone" type="tel" inputmode="tel" autocomplete="tel" placeholder="+7 (999) 999-99-99" value="${esc(phoneMask(r.phone||''))}" required></label>`:''}<label>Пароль<input name="password" type="password" autocomplete="new-password" minlength="12" maxlength="128" required><span class="small muted field-hint">Не менее 12 символов</span></label><label>Повторите пароль<input name="confirm" type="password" autocomplete="new-password" minlength="12" maxlength="128" required><span class="small field-hint match-hint" id="match-hint" aria-live="polite"></span></label><p class="small muted">${personal?'После создания пароля вы сможете войти в приложение SÕL.':'После сохранения пароля вы сможете войти в приложение SÕL.'}</p>${personal?`<label class="check-row consent-row"><input name="consent" type="checkbox" required><span>Принимаю ${docs}.</span></label><label class="check-row consent-row"><input name="dataConsent" type="checkbox" required><span>Даю <a href="/sol-stand/legal.html#consent">согласие на обработку персональных данных</a> на условиях <a href="/sol-stand/legal.html#privacy">Политики</a>.</span></label>`:''}<div id="accept-error" class="error" hidden></div><button class="primary auth-submit" type="submit">${personal?'Создать пароль':'Сохранить пароль'}</button></form>`;
    {const f=$('#accept-invite-form'),hint=$('#match-hint');if(f.elements.phone)bindPhoneMask(f.elements.phone);const sync=()=>{const a=f.elements.password.value,b=f.elements.confirm.value;if(!b){hint.textContent='';hint.className='small field-hint match-hint';return;}const ok=a===b;hint.textContent=ok?'Пароли совпадают':'Пароли не совпадают';hint.className=`small field-hint match-hint ${ok?'is-ok':'is-bad'}`;f.elements.confirm.setCustomValidity(ok?'':'Пароли не совпадают');};f.elements.password.addEventListener('input',sync);f.elements.confirm.addEventListener('input',sync);}
    $('#accept-invite-form').onsubmit=async e=>{e.preventDefault();const f=e.currentTarget;if(f.elements.password.value!==f.elements.confirm.value){errorBox($('#accept-error'),new Error('Пароли не совпадают.'));return;}busy(f,true);try{await api(`/invitations/${encodeURIComponent(token)}/accept`,{method:'POST',body:{password:f.elements.password.value,...(f.elements.name?{name:f.elements.name.value.trim()}:{}),...(f.elements.firstName?{name:[f.elements.firstName.value.trim(),f.elements.lastName.value.trim()].filter(Boolean).join(' ')}:{}),...(f.elements.phone?{phone:f.elements.phone.value.trim()}:{}),...(f.elements.email?{email:f.elements.email.value.trim()}:{}),...(f.elements.consent?{consent:f.elements.consent.checked,dataConsent:f.elements.dataConsent.checked}:{})},quietAuth:true});clearIdentity();history.replaceState(null,'',`${location.pathname}#/calendar`);login(personal?'Пароль создан. Теперь вы можете войти.':'Пароль сохранен. Теперь вы можете войти.','success');}catch(error){errorBox($('#accept-error'),error);}finally{if(f.isConnected)busy(f,false);}};
  }catch(e){host.innerHTML=`<h1>Не удалось открыть приглашение</h1><p class="error" role="alert">${esc(e.message)}</p><p>Если ссылка истекла или уже использована, попросите администратора выдать новую.</p><a class="primary button" href="#/calendar">К входу</a>`;}
}
// ТЗ 20.11.2026: «+7 (999) 999-99-99» while typing; 8 or 9 at the start become +7.
function phoneMask(value){const raw=String(value||'').trim();
  // After the «+7» already shown, a leading 8 or 7 of a full 11-digit number is the trunk prefix.
  let d=raw.startsWith('+7')?raw.slice(2).replace(/\D/g,''):raw.replace(/\D/g,'');
  if(!raw.startsWith('+7')&&d.length&&(d[0]==='8'||d[0]==='7'))d=d.slice(1);else if(d.length===11&&(d[0]==='8'||d[0]==='7'))d=d.slice(1);
  if(!d&&!raw.startsWith('+7'))return '';d='7'+d.slice(0,10);
  const p=[d.slice(1,4),d.slice(4,7),d.slice(7,9),d.slice(9,11)];let out='+7';if(p[0])out+=` (${p[0]}${p[0].length===3?')':''}`;if(p[1])out+=` ${p[1]}`;if(p[2])out+=`-${p[2]}`;if(p[3])out+=`-${p[3]}`;return out;}
function bindPhoneMask(input){if(!input)return;const check=()=>input.setCustomValidity(input.value.replace(/\D/g,'').length===11?'':'Введите номер полностью: +7 (999) 999-99-99');
  input.addEventListener('input',()=>{input.value=phoneMask(input.value);check();});input.addEventListener('focus',()=>{if(!input.value)input.value='+7 (';});input.addEventListener('blur',()=>{if(input.value.replace(/\D/g,'').length<=1)input.value='';});if(input.value)check();else input.setCustomValidity('Введите номер телефона');input.addEventListener('blur',check);}
async function registration(token){
  ctx.session=null;closeModal();app.innerHTML='<main id="main" class="invite-layout"><div class="wordmark"><img src="/sol-stand/icons/sol-logo.svg" alt="SÕL"></div><div class="paper-card" id="registration-content"><p role="status">Проверяем ссылку для регистрации…</p></div></main>';
  const host=$('#registration-content');
  if(!/^[A-Za-z0-9_-]{20,200}$/.test(token)){host.innerHTML='<h1>Ссылка недействительна</h1><p>Попросите администратора студии выдать новую ссылку.</p><a class="primary button" href="#/calendar">Ко входу</a>';return;}
  try{const r=await api(`/registration/${encodeURIComponent(token)}`,{quietAuth:true});if(!host.isConnected)return;host.innerHTML=`<p class="eyebrow">РЕГИСТРАЦИЯ ТРЕНЕРА</p><h1>Добро пожаловать в ${esc(r.studio.name)}</h1><p class="muted">Создайте аккаунт, чтобы самостоятельно бронировать зал и общаться со студией.</p><form id="registration-form"><label>Имя<input name="firstName" minlength="2" maxlength="60" autocomplete="given-name" required></label><label>Фамилия <span class="optional">необязательно</span><input name="lastName" maxlength="60" autocomplete="family-name"></label><label>Электронная почта<input name="email" type="email" maxlength="254" autocomplete="email" autocapitalize="none" required></label><label>Номер телефона<input name="phone" type="tel" inputmode="tel" autocomplete="tel" placeholder="+7 (999) 999-99-99" required></label><label>Пароль<input name="password" type="password" minlength="12" maxlength="128" autocomplete="new-password" required></label><label>Повторите пароль<input name="confirm" type="password" minlength="12" maxlength="128" autocomplete="new-password" required></label><label class="check-row consent-row"><input name="consent" type="checkbox" required><span>Принимаю <a href="/sol-stand/legal.html#agreement" target="_blank" rel="noreferrer">Пользовательское соглашение</a>, <a href="/sol-stand/legal.html#offer" target="_blank" rel="noreferrer">Публичную оферту</a> и <a href="/sol-stand/legal.html#booking-rules" target="_blank" rel="noreferrer">Правила бронирования</a>.</span></label><label class="check-row consent-row"><input name="dataConsent" type="checkbox" required><span>Даю <a href="/sol-stand/legal.html#consent" target="_blank" rel="noreferrer">согласие на обработку персональных данных</a> на условиях <a href="/sol-stand/legal.html#privacy" target="_blank" rel="noreferrer">Политики</a>.</span></label><p class="small muted">Не менее 12 символов.${r.remaining<=1000?` Осталось регистраций по этой ссылке: ${r.remaining}.`:''}</p><div id="registration-error" class="error" hidden></div><button class="primary" type="submit">Создать аккаунт</button></form>`;
    bindPhoneMask($('#registration-form').elements.phone);
    $('#registration-form').onsubmit=async e=>{e.preventDefault();const f=e.currentTarget;if(f.elements.password.value!==f.elements.confirm.value){errorBox($('#registration-error'),new Error('Пароли не совпадают.'));return;}busy(f,true);try{await api(`/registration/${encodeURIComponent(token)}`,{method:'POST',body:{name:[f.elements.firstName.value.trim(),f.elements.lastName.value.trim()].filter(Boolean).join(' '),email:f.elements.email.value.trim(),phone:f.elements.phone.value.trim(),password:f.elements.password.value,consent:f.elements.consent.checked,dataConsent:f.elements.dataConsent.checked},quietAuth:true});clearIdentity();const pending=pendingBooking();if(pending){try{sessionStorage.setItem(PENDING,JSON.stringify({...pending,registerToken:''}));}catch{}}history.replaceState(null,'',`${location.pathname}#/calendar`);login(pending?'Регистрация завершена. Войдите — выбранное время откроется для брони.':'Регистрация завершена. Войдите в свой аккаунт.','success');}catch(error){errorBox($('#registration-error'),error);}finally{if(f.isConnected)busy(f,false);}};
  }catch(e){host.innerHTML=`<h1>Не удалось открыть регистрацию</h1><p class="error" role="alert">${esc(e.message)}</p><p>Если ссылка истекла или лимит регистраций исчерпан, попросите администратора выдать новую.</p><a class="primary button" href="#/calendar">Ко входу</a>`;}
}
// 21.10.2026, §4: a trainer signs up without a personal link; the account
// opens after the e-mail is confirmed.
function signupPage(){
  ctx.session=null;closeModal();
  app.innerHTML=`<main id="main" class="invite-layout"><div class="wordmark"><img src="/sol-stand/icons/sol-logo.svg" alt="SÕL"></div><div class="paper-card" id="signup-content"><p class="eyebrow">РЕГИСТРАЦИЯ ТРЕНЕРА</p><h1>Создайте аккаунт</h1><p class="muted">Бронируйте залы студии, оплачивайте аренду и общайтесь со студией в приложении.</p>
    <form id="signup-form" class="compact-form"><label>Имя и фамилия<input name="name" minlength="2" maxlength="100" autocomplete="name" required></label><label>Электронная почта<input name="email" type="email" maxlength="254" autocomplete="email" autocapitalize="none" required><span class="small muted field-hint">На нее придет письмо для подтверждения.</span></label><label>Телефон<input name="phone" type="tel" maxlength="32" autocomplete="tel" inputmode="tel" placeholder="+7 900 000-00-00" required></label><label>Пароль<input name="password" type="password" minlength="12" maxlength="128" autocomplete="new-password" required><span class="small muted field-hint">Не менее 12 символов</span></label><label>Повторите пароль<input name="confirm" type="password" minlength="12" maxlength="128" autocomplete="new-password" required><span class="small field-hint match-hint" id="signup-match" aria-live="polite"></span></label>
    <label class="check-row consent-row"><input name="consent" type="checkbox" required><span>Принимаю <a href="/sol-stand/legal.html#agreement">Пользовательское соглашение</a>, <a href="/sol-stand/legal.html#offer">Публичную оферту</a> и <a href="/sol-stand/legal.html#booking-rules">Правила бронирования</a>.</span></label><label class="check-row consent-row"><input name="dataConsent" type="checkbox" required><span>Даю <a href="/sol-stand/legal.html#consent">согласие на обработку персональных данных</a> на условиях <a href="/sol-stand/legal.html#privacy">Политики</a>.</span></label>
    <div id="signup-error" class="error" hidden></div><button class="primary auth-submit" type="submit">Зарегистрироваться</button></form><p class="small auth-hint">Уже есть аккаунт? <a href="#/calendar" id="signup-login">Войти</a></p></div></main>`;
  const f=$('#signup-form'),hint=$('#signup-match');
  const sync=()=>{const a=f.elements.password.value,b=f.elements.confirm.value;if(!b){hint.textContent='';return;}const ok=a===b;hint.textContent=ok?'Пароли совпадают':'Пароли не совпадают';hint.className=`small field-hint match-hint ${ok?'is-ok':'is-bad'}`;f.elements.confirm.setCustomValidity(ok?'':'Пароли не совпадают');};
  f.elements.password.oninput=sync;f.elements.confirm.oninput=sync;
  $('#signup-login').onclick=e=>{e.preventDefault();history.replaceState(null,'',`${location.pathname}#/calendar`);login();};
  f.onsubmit=async e=>{e.preventDefault();if(f.getAttribute('aria-busy')==='true')return;clearError($('#signup-error'));busy(f,true,'Регистрируем…');
    try{const r=await api('/signup',{method:'POST',body:{name:f.elements.name.value.trim(),email:f.elements.email.value.trim(),phone:f.elements.phone.value.trim(),password:f.elements.password.value,consent:f.elements.consent.checked,dataConsent:f.elements.dataConsent.checked},quietAuth:true});
      $('#signup-content').innerHTML=`<p class="eyebrow">ПОЧТИ ГОТОВО</p><h1>Подтвердите почту</h1><p>Мы отправили письмо на <strong>${esc(r.email)}</strong>. Откройте ссылку из письма — после этого вы сможете войти. Ссылка действует 48 часов.</p><p class="small muted">Письма нет несколько минут? Проверьте «Спам» или зарегистрируйтесь еще раз с той же почтой — придет новое письмо.</p><a class="button primary" href="#/calendar" id="signup-done">Ко входу</a>`;
      $('#signup-done').onclick=e2=>{e2.preventDefault();history.replaceState(null,'',`${location.pathname}#/calendar`);login();};}
    catch(error){errorBox($('#signup-error'),error);}finally{if(f.isConnected)busy(f,false);}};
}
async function confirmSignup(token){
  ctx.session=null;closeModal();app.innerHTML='<main id="main" class="invite-layout"><div class="wordmark"><img src="/sol-stand/icons/sol-logo.svg" alt="SÕL"></div><div class="paper-card" id="confirm-content"><p role="status">Подтверждаем почту…</p></div></main>';
  try{await api('/signup/confirm',{method:'POST',body:{token},quietAuth:true});clearIdentity();history.replaceState(null,'',`${location.pathname}#/calendar`);login('Почта подтверждена. Теперь вы можете войти.','success');}
  catch(e){const host=$('#confirm-content');if(host)host.innerHTML=`<h1>Не удалось подтвердить почту</h1><p class="error" role="alert">${esc(e.message)}</p><a class="button primary" href="#/signup">Зарегистрироваться еще раз</a>`;}
}
// Stage 10: a trainer's personal link for clients — sign up, or sign in and join.
async function joinPage(code){
  ctx.session=null;closeModal();app.innerHTML='<main id="main" class="invite-layout"><div class="wordmark"><img src="/sol-stand/icons/sol-logo.svg" alt="SÕL"></div><div class="paper-card" id="join-content"><p role="status">Проверяем ссылку тренера…</p></div></main>';
  const host=$('#join-content'),bad=message=>{host.innerHTML=`<h1>Ссылка недействительна</h1><p class="muted">${esc(message||'Попросите у тренера новую ссылку.')}</p><a class="primary button" href="#/calendar">Ко входу</a>`;};
  if(!/^[A-Za-z0-9]{10,16}$/.test(code)){bad();return;}
  let r;try{r=await api(`/client-links/${encodeURIComponent(code)}`,{quietAuth:true});}catch(e){if(host.isConnected)bad(e.status===404?'':e.message);return;}
  if(!host.isConnected)return;
  host.innerHTML=`<p class="eyebrow">ПРИГЛАШЕНИЕ ОТ ТРЕНЕРА</p><h1>Вас приглашает ${esc(r.trainer.name)}</h1><p class="muted">${r.trainer.headline?`${esc(r.trainer.headline)}. `:''}В приложении SÕL вы будете видеть занятия, на которые вас записал тренер, и получать напоминания, переносы и отмены. Оплата занятий — напрямую тренеру.</p><p class="small">Уже есть аккаунт? <button type="button" class="text-button" id="join-login">Войти</button></p><form id="join-register"><label>Имя и фамилия<input name="name" minlength="2" maxlength="100" autocomplete="name" required></label><label>Электронная почта<input name="email" type="email" maxlength="254" autocomplete="email" autocapitalize="none" required><span class="small muted field-hint">По ней вы будете входить в приложение.</span></label><label>Телефон <span class="optional">необязательно</span><input name="phone" type="tel" maxlength="32" autocomplete="tel" placeholder="+7 900 000-00-00"></label><label>Пароль<input name="password" type="password" minlength="12" maxlength="128" autocomplete="new-password" required></label><label>Повторите пароль<input name="confirm" type="password" minlength="12" maxlength="128" autocomplete="new-password" required></label><p class="small muted">Не менее 12 символов.</p><label class="check-row consent-row"><input name="consent" type="checkbox" required><span>Принимаю <a href="/sol-stand/legal.html#agreement" target="_blank" rel="noreferrer">Пользовательское соглашение</a>.</span></label><label class="check-row consent-row"><input name="dataConsent" type="checkbox" required><span>Даю <a href="/sol-stand/legal.html#consent" target="_blank" rel="noreferrer">согласие на обработку персональных данных</a> на условиях <a href="/sol-stand/legal.html#privacy" target="_blank" rel="noreferrer">Политики</a>.</span></label><div id="join-error" class="error" hidden></div><button class="primary" type="submit">Создать аккаунт</button></form>`;
  $('#join-login').onclick=()=>{rememberJoin(code);history.replaceState(null,'',`${location.pathname}#/my-trainers`);login('Войдите — и вы присоединитесь к тренеру.','info');};
  $('#join-register').onsubmit=async e=>{e.preventDefault();const f=e.currentTarget;clearError($('#join-error'));if(f.elements.password.value!==f.elements.confirm.value){errorBox($('#join-error'),new Error('Пароли не совпадают.'));return;}busy(f,true);
    try{await api(`/client-links/${encodeURIComponent(code)}/register`,{method:'POST',body:{name:f.elements.name.value.trim(),email:f.elements.email.value.trim(),...(f.elements.phone.value.trim()?{phone:f.elements.phone.value.trim()}:{}),password:f.elements.password.value,consent:f.elements.consent.checked,dataConsent:f.elements.dataConsent.checked},quietAuth:true});
      clearIdentity();history.replaceState(null,'',`${location.pathname}#/sessions`);login('Аккаунт создан. Войдите — тренер уже видит вас в своем списке.','success');}
    catch(error){errorBox($('#join-error'),error);}finally{if(f.isConnected)busy(f,false);}};
}
// Stage 10b: «Хочу заниматься» from the public catalogue — sign up with a request, or sign in.
async function requestPage(id){
  ctx.session=null;closeModal();app.innerHTML='<main id="main" class="invite-layout"><div class="wordmark"><img src="/sol-stand/icons/sol-logo.svg" alt="SÕL"></div><div class="paper-card" id="request-content"><p role="status">Загружаем анкету тренера…</p></div></main>';
  const host=$('#request-content'),bad=()=>{host.innerHTML='<h1>Анкета недоступна</h1><p class="muted">Тренер скрыл анкету или она еще не опубликована.</p><a class="primary button" href="/trainers">Все тренеры</a>';};
  if(!/^[0-9a-f-]{36}$/i.test(id)){bad();return;}
  let t;try{t=(await api(`/public/trainers/${encodeURIComponent(id)}`,{quietAuth:true})).trainer;}catch{if(host.isConnected)bad();return;}
  if(!host.isConnected)return;
  host.innerHTML=`<p class="eyebrow">ЗАЯВКА ТРЕНЕРУ</p><h1>${esc(t.name)}</h1>${t.headline?`<p class="muted">${esc(t.headline)}</p>`:''}<p class="small">Создайте аккаунт — тренер получит вашу заявку. Когда тренер ее примет, занятия и напоминания появятся в приложении. Оплата занятий — напрямую тренеру.</p><p class="small">Уже есть аккаунт? <button type="button" class="text-button" id="request-login">Войти и отправить заявку</button></p><form id="request-register"><label>Имя и фамилия<input name="name" minlength="2" maxlength="100" autocomplete="name" required></label><label>Электронная почта<input name="email" type="email" maxlength="254" autocomplete="email" autocapitalize="none" required><span class="small muted field-hint">По ней вы будете входить в приложение.</span></label><label>Телефон <span class="optional">необязательно, его увидит тренер</span><input name="phone" type="tel" maxlength="32" autocomplete="tel" placeholder="+7 900 000-00-00"></label><label>Пароль<input name="password" type="password" minlength="12" maxlength="128" autocomplete="new-password" required></label><label>Повторите пароль<input name="confirm" type="password" minlength="12" maxlength="128" autocomplete="new-password" required></label><p class="small muted">Не менее 12 символов.</p><label class="check-row consent-row"><input name="consent" type="checkbox" required><span>Принимаю <a href="/sol-stand/legal.html#agreement" target="_blank" rel="noreferrer">Пользовательское соглашение</a>.</span></label><label class="check-row consent-row"><input name="dataConsent" type="checkbox" required><span>Даю <a href="/sol-stand/legal.html#consent" target="_blank" rel="noreferrer">согласие на обработку персональных данных</a> на условиях <a href="/sol-stand/legal.html#privacy" target="_blank" rel="noreferrer">Политики</a>.</span></label><div id="request-error" class="error" hidden></div><button class="primary" type="submit">Отправить заявку</button></form><p class="small"><a class="text-button" href="/trainers/${esc(t.id)}">← К анкете</a></p>`;
  $('#request-login').onclick=()=>{rememberRequest(t.id);history.replaceState(null,'',`${location.pathname}#/my-trainers`);login(`Войдите — и заявка уйдет тренеру ${t.name}.`,'info');};
  $('#request-register').onsubmit=async e=>{e.preventDefault();const f=e.currentTarget;clearError($('#request-error'));if(f.elements.password.value!==f.elements.confirm.value){errorBox($('#request-error'),new Error('Пароли не совпадают.'));return;}busy(f,true);
    try{await api(`/public/trainers/${encodeURIComponent(t.id)}/register`,{method:'POST',body:{name:f.elements.name.value.trim(),email:f.elements.email.value.trim(),...(f.elements.phone.value.trim()?{phone:f.elements.phone.value.trim()}:{}),password:f.elements.password.value,consent:f.elements.consent.checked,dataConsent:f.elements.dataConsent.checked},quietAuth:true});
      clearIdentity();history.replaceState(null,'',`${location.pathname}#/my-trainers`);login(`Аккаунт создан, заявка отправлена тренеру ${t.name}. Войдите, чтобы следить за ответом.`,'success');}
    catch(error){errorBox($('#request-error'),error);}finally{if(f.isConnected)busy(f,false);}};
}
onExpired(()=>{if(ctx.session)login('Сессия завершена. Войдите снова, чтобы продолжить.');});
// 12.10.2026: nested screens get a round «back» button left of the title. It
// steps back in history (keeping what was chosen) or, opened directly, goes to the parent.
// 13.10.2026: how deep inside the app this history entry is, kept in the
// entry itself — so after going back the count is right, and at the first
// screen (a cold start from a link or a push) «назад» goes to the parent.
let depth=0;
try{if(typeof history.state?.solDepth!=='number')history.replaceState({...(history.state||{}),solDepth:0},'');depth=history.state.solDepth;}catch{}
const PARENTS={luchi:'home',kiosk:'home',residency:'profile',presale:'profile?tab=residency',keys:'profile',money:'home','shift-close':'profile',revenue:'profile',finances:'profile','studio-clients':'profile',templates:'profile','reply-templates':'profile',history:'profile',payments:'profile',clients:'profile',anketa:'profile',subscriptions:'profile',wallet:'profile',settings:'profile',help:'profile',
  documents:'profile','profile-edit':'profile',rooms:'home',waitlist:'profile',shifts:'profile','day-bookings':'home','training-payments':'home',debts:'home',refunds:'home','waitlist-ready':'home','new-trainers':'home',supplies:'home',discounts:'home',finance:'home',support:'profile',occupancy:'home',notifications:'home',studio:'profile',promotions:'profile',analytics:'profile',staff:'profile',audit:'profile',invites:'trainers'};
// 23.10.2026: «Платежи» also get the round back button (to the home screen).
const STAFF_TOP=new Set(['trainers','messages','calendar','home']);
function parentOf(route){
  if(/^document\//.test(route))return 'documents';if(/^rooms\//.test(route))return 'rooms';if(/^trainers\/[0-9a-f-]{36}\/(debt|deposit|cashback|upcoming)$/.test(route))return route.replace(/\/[a-z]+$/,'');if(/^trainers\/[0-9a-f-]{36}(\/new)?$/.test(route))return 'trainers';if(/^chat\//.test(route))return 'messages';if(/^clients\/[0-9a-f-]{36}$/.test(route))return 'clients';if(/^waitlist\/[0-9a-f-]{36}$/.test(route))route='waitlist';
  if(ctx.config?.capabilities?.manageAll&&STAFF_TOP.has(route))return null;
  return PARENTS[route]||null;
}
function placeBack(){
  const main=$('#main');if(!main||!ctx.session)return;
  const route=(location.hash.replace(/^#\//,'')||'home').split('?')[0],parent=parentOf(route);
  if(!parent||main.querySelector('.back-btn'))return;
  const heading=main.querySelector('.page-heading h1,.room-detail h1,.profile-card h2,.narrow-card h1,.card-title');
  if(!heading)return;
  const row=document.createElement('div');row.className='title-row';heading.replaceWith(row);row.insertAdjacentHTML('beforeend',backButton(parent));row.appendChild(heading);
}
// ТЗ 03.11.2026: the active tab always stays in view on a phone.
document.addEventListener('click',e=>{const t=e.target.closest?.('.seg [role=tab],.segmented [role=tab]');if(t)t.scrollIntoView({inline:'center',block:'nearest',behavior:'smooth'});});
document.addEventListener('click',e=>{const m=$('#studio');if(m?.open&&!m.contains(e.target))m.open=false;});
document.addEventListener('keydown',e=>{const m=$('#studio');if(e.key==='Escape'&&m)m.open=false;});
document.addEventListener('click',e=>{const b=e.target.closest?.('[data-back]');if(!b)return;e.preventDefault();if(depth>0)history.back();else location.hash=`#/${b.dataset.back}`;});
new MutationObserver(()=>placeBack()).observe(document.getElementById('app'),{childList:true,subtree:true});
// ТЗ 14.11.2026: the staff calendar reloads its data in place; other screens are drawn again.
initPullToRefresh(async()=>{if(!ctx.session)return;if(ctx.clientMode){clientUI?.render();return;}if(ctx.view==='calendar'&&!ctx.trainerCalendar&&calendar?.refresh){await calendar.refresh();return;}renderRoute();await new Promise(r=>setTimeout(r,600));});
window.addEventListener('hashchange',()=>{const st=history.state;if(typeof st?.solDepth==='number')depth=st.solDepth;else{depth++;try{history.replaceState({...(st||{}),solDepth:depth},'');}catch{}}});
window.addEventListener('popstate',()=>{if(typeof history.state?.solDepth==='number')depth=history.state.solDepth;});
window.addEventListener('hashchange',()=>{if(!ctx.session&&studio&&!/^#\/(invite|register|join|trainer|confirm)\//.test(location.hash)&&location.hash!=='#/signup')login();else renderRoute();});
window.addEventListener('offline',updateNetwork);window.addEventListener('online',()=>{updateNetwork();poll();});document.addEventListener('visibilitychange',()=>{if(!document.hidden)poll();});
setInterval(poll,5000);
new MutationObserver(()=>{if(!navigator.onLine)updateNetwork();}).observe(app,{childList:true,subtree:true});
new MutationObserver(()=>{if(!navigator.onLine)updateNetwork();}).observe($('#dialog-body'),{childList:true,subtree:true});
// The new worker removes old demo shells on activation and never caches /api/.
if('serviceWorker' in navigator)navigator.serviceWorker.register('/sw.js').then(r=>r.update()).catch(()=>{});
watchPasswords();
interceptLegalLinks();
boot();
