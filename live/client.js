import {api,scoped} from './api.js';
import {WINTER} from './maket-art.js';
import {dockIcon} from './maket.js';
import {$,$$,esc,toast,errorBox,clearError,busy,fullDate,time,avatarHtml,modal} from './ui.js';
import {createCommunication} from './communication.js';
import {openAvatarEditor} from './avatar.js';
import {pushState,enablePush,disablePush,testPush} from './push.js';
import {mountAppBanner} from './install.js';
import {createLuchi} from './luchi-ui.js';
import {createHighlights} from './highlights.js';

// Stage 10: the cabinet of a trainer's client — own sessions, own trainers,
// notifications and profile. No calendar, rentals or money.
const ICONS={home:'<path d="M4 11.5 12 5l8 6.5"/><path d="M6.5 10v9.5h11V10"/>',chat:'<path d="M5 5.5h14a1.5 1.5 0 0 1 1.5 1.5v8a1.5 1.5 0 0 1-1.5 1.5H10l-4.5 3.5V16.5H5A1.5 1.5 0 0 1 3.5 15V7A1.5 1.5 0 0 1 5 5.5Z"/>',sessions:'<rect x="3.5" y="5" width="17" height="15" rx="2"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',trainers:'<circle cx="12" cy="8" r="3.5"/><path d="M5 20c1.2-3.6 4-5.5 7-5.5s5.8 1.9 7 5.5"/>',bell:'<path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15Z"/><path d="M10 20a2 2 0 0 0 4 0"/>',user:'<circle cx="12" cy="8" r="4"/><path d="M4 20c1.5-4 4.5-6 8-6s6.5 2 8 6"/>'};
const icon=name=>`<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${ICONS[name]}</svg>`;
const PENDING_JOIN='sol-pending-join';
export const rememberJoin=code=>{try{sessionStorage.setItem(PENDING_JOIN,code);}catch{}};
const PENDING_REQUEST='sol-pending-request';
export const rememberRequest=id=>{try{sessionStorage.setItem(PENDING_REQUEST,id);}catch{}};
const takeRequest=()=>{try{const c=sessionStorage.getItem(PENDING_REQUEST);sessionStorage.removeItem(PENDING_REQUEST);return c;}catch{return null;}};
const takeJoin=()=>{try{const c=sessionStorage.getItem(PENDING_JOIN);sessionStorage.removeItem(PENDING_JOIN);return c;}catch{return null;}};

export function createClientApp(ctx){
  const zone=ctx.studio.timezone;let unread=0,view='home';
  // 12.10.2026: personal chats with trainers use the same chat screens.
  const comm=createCommunication({config:{studio:ctx.studio,capabilities:{manageAll:false}},session:ctx.session,clientMode:true,trainers:[],
    get view(){return view;},setNotificationCount:n=>setCount(n),setMessageCount:n=>{const e=$('#message-count');if(e){e.textContent=n||'';e.hidden=!n;}}});
  const luchi=createLuchi({role:'client',zone});
  const news=createHighlights({...ctx,clientMode:true});
  const when=iso=>`${fullDate(iso,zone)}, ${time(iso,zone)}`;
  const day=iso=>new Intl.DateTimeFormat('ru-RU',{weekday:'long',day:'numeric',month:'long',timeZone:zone}).format(new Date(iso));

  async function mount(app){
    const u=ctx.session.user;
    app.innerHTML=`<div class="app-shell trainer-shell client-shell">${WINTER}<header class="app-header"><a class="wordmark" href="#/home" aria-label="SÕL — главная"><img src="/sol-stand/icons/sol-logo.svg" alt=""></a><nav aria-label="Основная навигация"><a href="#/home" data-nav="home" aria-label="Главная">${dockIcon('home')}<span class="dock-label">Главная</span></a><a href="#/trainers" data-nav="trainers" aria-label="Тренеры">${dockIcon('team')}<span class="dock-label">Тренеры</span></a><a href="#/sessions" data-nav="sessions" class="nav-main" aria-label="Занятия">${dockIcon('calendar')}<span class="dock-label">Занятия</span></a><a href="#/messages" data-nav="messages" aria-label="Чат">${dockIcon('chat')}<span class="dock-label">Чат</span><span id="message-count" class="counter" hidden></span></a><a href="#/profile" data-nav="profile" aria-label="Профиль">${dockIcon('user')}<span class="dock-label">Профиль</span></a></nav><a href="#/notifications" class="header-bell" data-nav="notifications" aria-label="Уведомления">${icon('bell')}<span id="notification-count" class="counter" hidden></span></a></header><div id="app-banner" class="app-banner" role="region" aria-label="Подсказка" hidden></div><main id="main" class="main-content"></main><footer class="app-footer"><span>SÕL · Пространство для независимых тренеров</span></footer></div>`;
    const code=takeJoin();
    if(code){try{const r=await api(scoped('/client/join'),{method:'POST',body:{code}});toast(`Вы присоединились к тренеру ${r.trainer.name}.`);}catch(e){toast(e.message);}}
    const wanted=takeRequest();
    if(wanted){try{const r=await api(scoped('/client/requests'),{method:'POST',body:{trainerId:wanted}});toast(r.status==='active'?`Вы уже занимаетесь у тренера ${r.trainer.name}.`:`Заявка отправлена тренеру ${r.trainer.name}. Ответ придет в уведомления.`);}catch(e){toast(e.message);}}
    render();mountAppBanner();poll();
  }
  function render(){
    const raw=(location.hash.replace(/^#\//,'')||'home').split('?')[0],route=raw==='my-trainers'?'trainers':raw,chat=route.match(/^chat\/([0-9a-f-]{36})$/);
    view=chat?'chat':['home','sessions','trainers','messages','notifications','profile','luchi'].includes(route)?route:'home';
    const nav=view==='chat'?'messages':view;
    $$('[data-nav]').forEach(a=>{a.classList.toggle('active',a.dataset.nav===nav);if(a.dataset.nav===nav)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current');});
    const main=$('#main');if(!main)return;window.scrollTo(0,0);
    if(chat)return comm.conversation(main,chat[1]);
    if(view==='messages')return comm.mount(main);
    if(view==='notifications')return comm.notificationsMount(main);
    if(view==='luchi'){const q=new URLSearchParams(location.hash.split('?')[1]||'');main.innerHTML='<section class="page-heading"><div><h1>Лучи</h1></div></section><div id="luchi-host"></div>';return luchi.mount($('#luchi-host'),{tab:q.get('tab')||'kiosk',order:q.get('order')});}
    ({home,sessions,trainers,profile})[view](main);
  }

  const STATUS={upcoming:'Запланировано',completed:'Состоялось',cancelled:'Отменено'};
  const sessionCard=s=>`<li><button type="button" class="session-card status-${esc(s.status)}" data-session="${esc(s.id)}"><span><span class="session-day">${esc(day(s.startsAt))}</span><span class="session-time">${time(s.startsAt,zone)}–${time(s.endsAt,zone)}</span><span class="small muted">${esc(s.trainerName||'Тренер')} · ${esc(s.roomName)}</span></span><span class="badge">${STATUS[s.status]}</span></button></li>`;
  const showSession=s=>modal('Занятие',`<dl class="detail-list"><div><dt>Дата</dt><dd>${esc(day(s.startsAt))}</dd></div><div><dt>Время</dt><dd>${time(s.startsAt,zone)}–${time(s.endsAt,zone)}</dd></div><div><dt>Зал</dt><dd>${esc(s.roomName)}</dd></div><div><dt>Тренер</dt><dd>${esc(s.trainerName||'Тренер')}</dd></div><div><dt>Статус</dt><dd>${STATUS[s.status]}</dd></div></dl>`);
  const bindSessions=(box,list)=>$$('[data-session]',box).forEach(b=>b.onclick=()=>showSession(list.find(x=>x.id===b.dataset.session)));

  // ТЗ 03.11.2026 §1.3: a personal page: greeting and the nearest session.
  async function home(main){
    const h=new Date().getHours(),hello=h>=5&&h<12?'Доброе утро':h>=12&&h<18?'Добрый день':h>=18&&h<23?'Добрый вечер':'Доброй ночи',first=ctx.session.user.name.trim().split(/\s+/)[0];
    main.innerHTML=`<section class="home-top"><h1 class="greeting">${esc(hello)}, ${esc(first)}</h1></section><section class="hl-row" id="client-news-box" hidden><h2>Новости студии</h2><div class="hl-strip" id="client-news"></div></section><section class="card home-card" id="client-next"><p role="status" class="muted">Загружаем…</p></section><section class="card home-card" id="home-luchi" hidden></section>`;luchi.homeCard($('#home-luchi'));news.strip($('#client-news'),$('#client-news-box'));
    let r;try{r=await api(scoped('/client/home'));}catch(e){$('#client-next').innerHTML=`<div class="error" role="alert">${esc(e.message)}</div>`;return;}
    const box=$('#client-next');if(!box)return;const next=r.upcoming[0];
    box.innerHTML=next?`<div class="section-head"><h2>Ближайшее занятие</h2><a class="go" href="#/sessions">Все занятия</a></div><ul class="session-list">${sessionCard(next)}</ul>`:'<p class="client-empty">Пока нет предстоящих занятий. Найдите тренера, с которым захочется начать 🤎</p><a class="button primary" href="#/trainers">Найти тренера</a>';
    bindSessions(box,r.upcoming);
  }

  // §1.5: one switcher, compact cards, no long explanations.
  async function sessions(main){
    let tab='upcoming',r=null;
    main.innerHTML='<section class="page-heading"><div><h1>Мои занятия</h1></div></section><div class="seg" role="tablist" id="session-tabs">'+[['upcoming','Предстоящие'],['past','Прошедшие'],['cancelled','Отмененные']].map(([k,l])=>`<a role="tab" href="#" data-tab="${k}" aria-selected="${k===tab}">${l}</a>`).join('')+'</div><div id="client-sessions"><p role="status">Загружаем…</p></div>';
    const paint=()=>{const box=$('#client-sessions');if(!box||!r)return;const list=tab==='upcoming'?r.upcoming:r.past.filter(s=>tab==='cancelled'?s.status==='cancelled':s.status==='completed');
      box.innerHTML=list.length?`<ul class="session-list">${list.map(sessionCard).join('')}</ul>`:tab==='upcoming'?'<div class="client-empty-box"><h2>Пока нет предстоящих занятий</h2><p class="muted">Когда тренер запишет вас на занятие, оно появится здесь</p><a class="button secondary" href="#/trainers">Посмотреть тренеров</a></div>':`<p class="muted">${tab==='past'?'Прошедших занятий пока нет.':'Отмененных занятий нет.'}</p>`;bindSessions(box,list);};
    $$('[data-tab]',main).forEach(a=>a.onclick=e=>{e.preventDefault();tab=a.dataset.tab;$$('[data-tab]',main).forEach(x=>x.setAttribute('aria-selected',String(x===a)));paint();});
    try{r=await api(scoped('/client/home'));paint();}catch(e){$('#client-sessions').innerHTML=`<div class="error" role="alert">${esc(e.message)}</div>`;}
  }

  async function trainers(main){
    main.innerHTML='<section class="page-heading"><div><h1>Найдите своего тренера</h1><p class="muted">Выберите направление и познакомьтесь с тренерами SÕL.</p></div></section><div id="client-catalog"><p role="status">Загружаем…</p></div><h2 class="client-sub">Мои тренеры</h2><div id="client-trainers"><p role="status">Загружаем…</p></div><section class="paper-card narrow-card"><h2>Присоединиться по ссылке</h2><p class="small muted">Вставьте ссылку, которую прислал тренер, или код из нее.</p><form id="join-form" class="inline-fields"><input name="code" required maxlength="200" placeholder="https://solprivate.ru/app.html#/join/…" aria-label="Ссылка или код тренера"><button class="primary" type="submit">Присоединиться</button></form><div id="join-error" class="error" hidden></div></section>';    $('#join-form').onsubmit=async e=>{e.preventDefault();const f=e.currentTarget,raw=f.elements.code.value.trim(),code=(raw.match(/join\/([A-Za-z0-9]{10,16})/)||[])[1]||raw;busy(f,true);clearError($('#join-error'));
      try{const r=await api(scoped('/client/join'),{method:'POST',body:{code}});toast(`Вы присоединились к тренеру ${r.trainer.name}.`);trainers(main);}catch(error){errorBox($('#join-error'),error);}finally{if(f.isConnected)busy(f,false);}};
    try{const r=await api(scoped('/client/home'));
      $('#client-trainers').innerHTML=r.trainers.length?`<section class="list-card client-list">${r.trainers.map(t=>`<div class="request-row">${avatarHtml(t.avatar,t.name)}<span class="client-row-text"><strong>${esc(t.name)}</strong><span class="small muted">${t.status==='requested'?'Заявка отправлена':esc(t.headline||'')}${t.phone?` · <a href="tel:${esc(t.phone.replace(/[^0-9+]/g,''))}">${esc(t.phone)}</a>`:''}</span></span>${t.status==='active'?`<button class="secondary small-button" type="button" data-write="${esc(t.id)}">Написать</button>`:''}</div>`).join('')}</section>`:'<p class="muted">Вы пока не занимаетесь ни у одного тренера. Найдите тренера в каталоге или откройте ссылку, которую прислал ваш тренер.</p>';}
    catch(e){$('#client-trainers').innerHTML=`<div class="error" role="alert">${esc(e.message)}</div>`;}
    $$('[data-write]').forEach(b=>b.onclick=()=>comm.openTrainerChat(b.dataset.write));catalog();
  }

  // §1.4: the same public cards as the catalogue page, nothing is duplicated.
  async function catalog(){
    const box=$('#client-catalog');if(!box)return;let list,names;
    try{[list,names]=await Promise.all([api('/public/trainers'),api('/public/trainer-directions')]);}catch(e){box.innerHTML=`<div class="error" role="alert">${esc(e.message)}</div>`;return;}
    const trainers=list.trainers,picked=new Set();let q='';
    const all=[...new Set([...names.directions,...trainers.flatMap(t=>t.directions)])];
    const rub=m=>new Intl.NumberFormat('ru-RU').format(Math.round(m/100));
    box.innerHTML=`<label class="search-field"><span class="sr-only">Поиск по имени</span><input type="search" id="cc-q" placeholder="Поиск по имени"></label><div class="chip-row" id="cc-chips"><button type="button" class="chip" data-d="" aria-pressed="true">Все</button>${all.map(d=>`<button type="button" class="chip" data-d="${esc(d)}" aria-pressed="false">${esc(d)}</button>`).join('')}</div><button type="button" class="text-button small" id="cc-reset" hidden>Сбросить фильтры</button><ul class="client-cards" id="cc-list"></ul>`;
    const paint=()=>{const text=q.toLowerCase(),shown=trainers.filter(t=>(!picked.size||t.directions.some(d=>picked.has(d)))&&(!text||t.name.toLowerCase().includes(text)));
      $$('[data-d]',box).forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.d?picked.has(b.dataset.d):!picked.size)));$('#cc-reset').hidden=!picked.size&&!text;
      $('#cc-list').innerHTML=shown.length?shown.map(t=>`<li class="client-card">${t.photo?`<img src="${esc(t.photo)}" alt="" loading="lazy">`:`<span class="client-card-photo is-letters" aria-hidden="true">${esc(t.name.trim().split(/\s+/).slice(0,2).map(x=>x[0]).join(''))}</span>`}<div><strong>${esc(t.name)}</strong>${t.directions.length?`<p class="small muted">${esc(t.directions.join(' · '))}</p>`:''}${t.experience?`<p class="small">Опыт: ${esc(t.experience)}</p>`:''}${(t.prices||[]).filter(p=>p.amountMinor>0).map(p=>`<p class="small">${rub(p.amountMinor)} руб.${p.comment?` — ${esc(p.comment)}`:''}</p>`).join('')}<a class="button secondary small" href="/trainers/${esc(t.id)}">Подробнее</a></div></li>`).join(''):'<li class="muted">По вашему запросу тренеры не найдены. Попробуйте выбрать другое направление.</li>';};
    $$('[data-d]',box).forEach(b=>b.onclick=()=>{const d=b.dataset.d;if(!d)picked.clear();else if(picked.has(d))picked.delete(d);else picked.add(d);paint();});
    $('#cc-q').oninput=e=>{q=e.target.value.trim();paint();};$('#cc-reset').onclick=()=>{picked.clear();q='';$('#cc-q').value='';paint();};paint();
  }

  async function profile(main){
    const u=ctx.session.user;
    main.innerHTML=`<section class="card profile-head"><button type="button" class="avatar-btn" id="avatar-open" aria-label="Фото профиля">${avatarHtml(u.avatar,u.name,'ava-lg')}</button><div class="profile-who"><h2>${esc(u.name)}</h2><p class="muted">${esc(u.email)}</p></div></section><div class="profile-grid">
      <section class="paper-card"><h2>Мои данные</h2><form id="client-profile"><label>Имя и фамилия<input name="name" required minlength="2" maxlength="100" value="${esc(u.name)}"></label><label>Телефон <span class="optional">необязательно</span><input name="phone" type="tel" maxlength="32" value="${esc(u.phone||'')}"></label><p class="small muted">Почта для входа: ${esc(u.email)}</p><div id="client-profile-error" class="error" hidden></div><button class="primary" type="submit">Сохранить</button></form></section>
      <section class="paper-card"><h2>Пароль</h2><form id="client-password"><label>Текущий пароль<input name="currentPassword" type="password" autocomplete="current-password" required maxlength="128"></label><label>Новый пароль<input name="newPassword" type="password" autocomplete="new-password" minlength="12" maxlength="128" required></label><div id="client-password-error" class="error" hidden></div><button class="primary" type="submit">Сменить пароль</button></form></section>
      <section class="paper-card"><h2>Уведомления на телефоне</h2><p class="small muted">Напоминания перед занятием, переносы и отмены.</p><div id="push-box"><p role="status" class="small">Проверяем…</p></div><p class="small"><a class="go" href="/sol-stand/legal.html">Документы студии</a></p></section></div><button class="secondary logout-bottom" id="logout">Выйти</button>`;
    $('#avatar-open').onclick=()=>openAvatarEditor(ctx,{onChange:()=>{$$('.profile-link .ava').forEach(e=>{e.outerHTML=avatarHtml(u.avatar,u.name);});profile(main);}});
    $('#logout').onclick=async()=>{try{await api('/auth/logout',{method:'POST'});}catch{}ctx.signOut('Вы вышли из аккаунта.');};
    $('#client-profile').onsubmit=async e=>{e.preventDefault();const f=e.currentTarget;busy(f,true);clearError($('#client-profile-error'));
      try{const r=await api('/auth/profile',{method:'PATCH',body:{name:f.elements.name.value.trim(),...(f.elements.phone.value.trim()?{phone:f.elements.phone.value.trim()}:{})}});Object.assign(ctx.session.user,r.user);toast('Сохранено.');}catch(error){errorBox($('#client-profile-error'),error);}finally{if(f.isConnected)busy(f,false);}};
    $('#client-password').onsubmit=async e=>{e.preventDefault();const f=e.currentTarget;busy(f,true);clearError($('#client-password-error'));
      try{await api('/auth/password',{method:'POST',body:{currentPassword:f.elements.currentPassword.value,newPassword:f.elements.newPassword.value}});ctx.signOut('Пароль изменен. Войдите с новым паролем.');}catch(error){errorBox($('#client-password-error'),error);}finally{if(f.isConnected)busy(f,false);}};
    const box=$('#push-box');let state;try{state=await pushState();}catch{state='unsupported';}
    if(!box.isConnected)return;
    const text={'install-first':'На iPhone уведомления работают в установленном приложении: Safari → «Поделиться» → «На экран „Домой“».',unsupported:'Этот браузер не поддерживает уведомления.',unavailable:'Уведомления пока не настроены студией.',denied:'Уведомления запрещены в настройках телефона.',off:'Уведомления выключены.',on:'Уведомления включены.'}[state];
    box.innerHTML=`<p class="small">${esc(text)}</p>${state==='off'?'<button class="primary" type="button" id="push-on">Включить</button>':''}${state==='on'?'<div class="action-row"><button class="secondary" type="button" id="push-test">Проверочное</button><button class="secondary" type="button" id="push-off">Выключить</button></div>':''}`;
    const act=(id,fn,done)=>$('#'+id)?.addEventListener('click',async()=>{try{await fn();toast(done);profile(main);}catch(error){toast(error.message);}});
    act('push-on',enablePush,'Уведомления включены.');act('push-off',disablePush,'Уведомления выключены.');act('push-test',testPush,'Отправили проверочное уведомление.');
  }

  function setCount(n){unread=n;const e=$('#notification-count');if(e){e.textContent=n||'';e.hidden=!n;}}
  async function poll(){try{await comm.poll();}catch{}}
  return {mount,render,poll};
}
