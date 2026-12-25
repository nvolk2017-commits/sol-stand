import {api,scoped} from './api.js';
import {$,$$,esc,key,time,fullDate,dateKey,option,toast,modal,closeModal,errorBox,clearError,linkifyBooking,avatarHtml,backButton,money,plural,tidy} from './ui.js';
import {back,arrow,nothing,dockIcon,loading} from './maket.js';

// 12.10.2026: chats as in a messenger. «Чаты» lists the studio chat (pinned
// first for a trainer) and personal chats with clients, newest first; a chat
// opens on its own screen with the input fixed above the keyboard. The same
// module serves trainers, staff and clients (ctx.clientMode).
export function createCommunication(ctx) {
  let threads=[],threadsLoaded=false,notifications=[],unread=0,host=null,pollPromise=null;
  const zone=ctx.config.studio.timezone,userId=ctx.session.user.id;
  const staff=()=>Boolean(ctx.config.capabilities?.manageAll);
  // ТЗ 25.12.2026: у тренера чат и уведомления — в разметке макета.
  const mk=!ctx.clientMode&&!staff();
  const drafts=new Map(),sending=new Map();
  let screen=null; // the open conversation: {id,root,messages,cursor,lastRead,sig}

  // ---- How a chat looks from this account ----
  // ТЗ 15.11.2026: the studio chat wears the SÕL app icon, in a circle.
  const STUDIO_AVA='<span class="ava ava-studio" aria-hidden="true"><img src="/sol-stand/icons/icon-192.png" alt=""></span>';
  const face=t=>t.kind==='studio'?'<img class="avatarSOL" src="/sol-stand/assets/maket/chat-studio.svg" alt="">':t.clientAvatar?`<img class="avatarSOL" src="${esc(t.clientAvatar)}" alt="">`:`<span class="avatarSOL icebox">${esc((t.clientName||'S')[0])}</span>`;
  const title=t=>t.kind==='studio-client'?(staff()?`${t.clientName} · клиент`:'Студия SÕL'):t.kind==='client'?(t.clientId===userId?t.trainerName:t.clientName):staff()?`${t.trainerName}${t.trainerPhone4?` · ${t.trainerPhone4}`:''}`:'Студия SÕL';
  const ava=(t,cls='')=>t.kind==='studio-client'?(staff()?avatarHtml(t.clientAvatar,t.clientName,cls):STUDIO_AVA):t.kind==='client'?(t.clientId===userId?avatarHtml(t.trainerAvatar,t.trainerName,cls):avatarHtml(t.clientAvatar,t.clientName,cls)):staff()?avatarHtml(t.trainerAvatar,t.trainerName,cls):STUDIO_AVA;
  const stamp=iso=>{if(!iso)return '';const d=dateKey(iso,zone),today=dateKey(new Date().toISOString(),zone),yesterday=dateKey(new Date(Date.now()-864e5).toISOString(),zone);
    return d===today?time(iso,zone):d===yesterday?'вчера':new Intl.DateTimeFormat('ru-RU',{timeZone:zone,day:'numeric',month:'short'}).format(new Date(iso)).replace('.','');};
  const dayLabel=iso=>{const d=dateKey(iso,zone),today=dateKey(new Date().toISOString(),zone),yesterday=dateKey(new Date(Date.now()-864e5).toISOString(),zone);
    return d===today?'Сегодня':d===yesterday?'Вчера':d.slice(0,4)===today.slice(0,4)?new Intl.DateTimeFormat('ru-RU',{timeZone:zone,day:'numeric',month:'long'}).format(new Date(iso)):fullDate(iso,zone);};
  const lastAt=t=>t.lastMessage?.createdAt||t.updatedAt;

  // ---- Polling: counters, the list and the open chat ----
  function poll(){if(pollPromise)return pollPromise;pollPromise=readPoll().finally(()=>{pollPromise=null;});return pollPromise;}
  async function readPoll(){
    const results=await Promise.allSettled([api(scoped('/notifications')),api(scoped('/messages/threads'))]);
    if(ctx.session?.user.id!==userId)return;
    if(results[0].status==='fulfilled'){notifications=results[0].value.notifications;unread=results[0].value.unreadCount;ctx.setNotificationCount(unread);if(ctx.view==='notifications')renderNotifications(false);}
    if(results[1].status==='fulfilled'){
      threads=results[1].value.threads;threadsLoaded=true;ctx.setMessageCount(threads.reduce((n,t)=>n+(t.unreadCount||0),0));
      if(ctx.view==='messages')renderList();
      // A reminder card follows its booking (payment, cancellation), so a chat
      // with an open card is re-read on every poll.
      if(screen&&ctx.view==='chat'){const t=threads.find(x=>x.id===screen.id);if(t&&t.lastMessage&&(t.lastMessage.id!==screen.messages.at(-1)?.id||screen.messages.some(m=>m.kind==='booking_card'&&m.booking&&(m.booking.status==='confirmed'||m.booking.balanceDueMinor>0))))loadMessages(screen,true);}
    }
    if(ctx.view==='messages'&&results[1].status==='rejected'&&$('#chat-error'))errorBox($('#chat-error'),results[1].reason);
    if(ctx.view==='notifications'&&results[0].status==='rejected'&&$('#notifications-error'))errorBox($('#notifications-error'),results[0].reason);
  }

  // ---- Opening a chat ----
  async function ensure(body){
    try{const r=await api(scoped('/messages/threads'),{method:'POST',body});if(ctx.session?.user.id!==userId)return;
      threads=[r.thread,...threads.filter(t=>t.id!==r.thread.id)];location.hash=`#/chat/${r.thread.id}`;}
    catch(e){toast(e.message);}
  }
  // A trainer (or staff for a trainer) opens the studio chat.
  const start=trainerId=>ensure(ctx.clientMode?{studio:true}:staff()?{trainerId}:{});
  // A trainer with a client, or a client with a trainer.
  const openClientChat=clientId=>ensure({clientId});
  const openTrainerChat=trainerId=>ensure({trainerId,clientId:userId});

  // ---- «Чаты» ----
  function mount(container){
    host=container;screen=null;
    if(mk)container.innerHTML=`<div class="flow"><h1>Чаты</h1><label class="icebox searchSOL"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><circle cx="10" cy="10" r="7"/><path d="M15 15L22 22"/></svg><input aria-label="Поиск" type="search" id="chat-search" placeholder="Поиск" autocomplete="off" enterkeyhint="search"></label><div id="chat-error" class="error" hidden></div><div id="chat-list" aria-live="polite">${loading()}</div></div>`;
    else container.innerHTML=`<section class="page-heading chats-heading"><div><h1>Чаты</h1></div>${staff()?'<button type="button" class="secondary small-button" id="new-chat">Написать тренеру</button>':''}</section>
      <label class="search-field"><span class="sr-only">Поиск</span><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><circle cx="11" cy="11" r="6.5"/><path d="m16 16 4 4"/></svg><input type="search" id="chat-search" placeholder="${staff()?'Поиск по имени или телефону':'Поиск'}" autocomplete="off" enterkeyhint="search"></label>
      <div id="chat-error" class="error" hidden></div><div id="chat-list" class="list-card chat-list" aria-live="polite"><p class="muted list-empty">Загружаем…</p></div>`;
    $('#chat-search').oninput=()=>renderList(true);
    $('#new-chat')?.addEventListener('click',()=>{
      // 21.10.2026, §5: a search window — photo, name and the last 4 phone digits.
      modal('Написать тренеру',`<div class="pick-trainer"><label class="search-field"><span class="sr-only">Поиск тренера</span><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><circle cx="11" cy="11" r="6.5"/><path d="m16 16 4 4"/></svg><input type="search" id="pick-search" placeholder="Имя или телефон" autocomplete="off" enterkeyhint="search"></label><div class="pick-list" id="pick-list" role="listbox"></div></div>`);
      const draw=()=>{const q=$('#pick-search').value.trim().toLowerCase(),digits=q.replace(/\D/g,'');
        const list=(ctx.trainers||[]).filter(t=>!q||t.name.toLowerCase().includes(q)||(digits.length>=2&&String(t.phone||'').replace(/\D/g,'').includes(digits)));
        $('#pick-list').innerHTML=list.length?list.map(t=>`<button type="button" class="chat-row pick-row" data-pick="${esc(t.id)}">${avatarHtml(t.avatar,t.name)}<span class="chat-row-text"><strong>${esc(t.name)}${t.phone4?` · ${esc(t.phone4)}`:''}</strong></span></button>`).join(''):'<p class="muted small list-empty">Никого не нашли.</p>';
        $$('[data-pick]',$('#pick-list')).forEach(b=>b.onclick=()=>{closeModal();start(b.dataset.pick);});};
      $('#pick-search').oninput=draw;draw();$('#pick-search').focus();
    });
    renderList(true);poll();
  }
  let listSig='';
  function renderList(force=false){
    const list=host?.querySelector('#chat-list');if(!list?.isConnected||ctx.view!=='messages')return;
    const q=(host.querySelector('#chat-search')?.value||'').trim().toLowerCase();
    let rows=threads.slice().sort((a,b)=>String(lastAt(b)).localeCompare(String(lastAt(a))));
    // A trainer always sees «Студия SÕL» first, even before the first message.
    if(!staff()){const kind=ctx.clientMode?'studio-client':'studio',studio=rows.find(t=>t.kind===kind);rows=rows.filter(t=>t!==studio);rows.unshift(studio||{id:'',kind,placeholder:true});}
    if(q)rows=rows.filter(t=>title(t).toLowerCase().includes(q)||(t.lastMessage?.body||'').toLowerCase().includes(q));
    const sig=JSON.stringify([rows,q,threadsLoaded]);if(!force&&sig===listSig)return;listSig=sig;
    if(!threadsLoaded&&!rows.length){list.innerHTML='<p class="muted list-empty">Загружаем…</p>';return;}
    if(mk)list.innerHTML=rows.length?`<div class="icebox chatsSOL">${rows.map(t=>{const m=t.lastMessage;
      return `<button type="button" data-open="${esc(t.id)}"${t.placeholder?' data-studio="1"':''}>${face(t)}<span><b>${esc(title(t))}</b><small>${m?`${m.senderId===userId?'Вы: ':''}${esc(m.kind==='text'||m.senderId?m.body:tidy(m.body))}`:t.kind==='studio'?'Вопросы по бронированиям и оплатам':'Начните разговор'}</small></span><span class="stampSOL">${esc(stamp(m?.createdAt))}${t.unreadCount?`<i>${t.unreadCount}</i>`:''}</span></button>`;}).join('')}</div>`:nothing(q?'Ничего не найдено':'Чатов пока нет',q?'Попробуйте другое имя.':'Чат с клиентом открывается из его карточки в разделе «Клиенты».','',dockIcon('chat'));
    else list.innerHTML=rows.length?rows.map(t=>{const m=t.lastMessage,mine=m&&m.senderId===userId;
      return `<button type="button" class="chat-row${t.unreadCount?' unread':''}" data-open="${esc(t.id)}"${t.placeholder?' data-studio="1"':''}>${ava(t)}<span class="chat-row-text"><span class="chat-row-top"><strong>${esc(title(t))}</strong><time>${esc(stamp(m?.createdAt))}</time></span><span class="chat-row-bottom"><span class="chat-last">${m?`${mine?'Вы: ':staff()&&m&&m.senderId&&m.senderId!==(t.kind==='studio-client'?t.clientId:t.trainerId)&&m.senderName?`${m.senderName.split(/\s+/)[0]}: `:''}${esc(m.kind==='text'||m.senderId?m.body:tidy(m.body))}`:t.kind==='studio'&&!staff()?'Вопросы по бронированиям и оплатам':'Начните разговор'}</span>${t.unreadCount?`<span class="counter">${t.unreadCount}</span>`:''}</span></span></button>`;}).join('')
      :`<div class="empty-state small-empty"><h2>${q?'Ничего не найдено':'Чатов пока нет'}</h2><p class="muted">${q?'Попробуйте другое имя.':ctx.clientMode?'Напишите своему тренеру из раздела «Тренеры».':staff()?'Нажмите «Написать тренеру», чтобы начать переписку.':'Чат с клиентом открывается из его карточки: «Мои клиенты» → клиент → «Написать».'}</p></div>`;
    $$('[data-open]',list).forEach(b=>b.onclick=()=>{if(b.dataset.studio)start(ctx.session.user.id);else location.hash=`#/chat/${b.dataset.open}`;});
  }

  // ---- A conversation ----
  async function conversation(container,id){
    host=container;
    const s={id,root:null,messages:[],cursor:null,lastRead:'',sig:''};screen=s;
    if(!threadsLoaded)await poll();
    if(screen!==s)return;
    const t=threads.find(x=>x.id===id);
    if(!t){container.innerHTML=`<div class="empty-state"><h1>Чат недоступен</h1><p class="muted">Переписка не найдена или у вас больше нет к ней доступа.</p><a class="button primary" href="#/messages">Все чаты</a></div>`;return;}
    document.documentElement.classList.add('in-chat');
    if(mk)container.innerHTML=`<div class="flow"><section class="threadSOL chat-mk" aria-label="Переписка: ${esc(title(t))}"><div class="rh"><button type="button" class="arr" data-back="messages" aria-label="Назад">${arrow(true)}</button>${face(t)}<b>${esc(title(t))}</b></div><div class="dialogSOL" id="chat-scroll" tabindex="0"><button type="button" class="solLink" id="older" hidden>Показать ранее</button><div id="chat-log" role="log" aria-live="polite" aria-relevant="additions"></div></div><div id="chat-send-error-box"></div><form class="icebox composerSOL" id="chat-form"><textarea id="chat-body" name="body" rows="1" maxlength="4000" aria-label="Сообщение" placeholder="Сообщение…" enterkeyhint="send" required></textarea><button type="submit" class="primarySOL send-btn" aria-label="Отправить">→</button><div id="chat-send-error" class="error" hidden></div></form></section></div>`;
    else container.innerHTML=`<section class="chat-screen" aria-label="Переписка: ${esc(title(t))}"><header class="chat-top">${backButton('messages')}${ava(t,'ava-sm')}<h1 class="chat-title">${esc(title(t))}</h1>${staff()&&t.kind==='studio'?`<a class="button secondary small-button chat-card-link" href="#/trainers/${esc(t.trainerId)}">Карточка</a>`:''}</header>
      <div class="chat-scroll" id="chat-scroll" tabindex="0"><button type="button" class="text-button older" id="older" hidden>Показать ранее</button><div id="chat-log" role="log" aria-live="polite" aria-relevant="additions"></div></div>
      <form class="chat-input" id="chat-form"><label class="sr-only" for="chat-body">Сообщение</label><textarea id="chat-body" name="body" rows="1" maxlength="4000" placeholder="Сообщение..." enterkeyhint="send" required></textarea><button type="submit" class="send-btn" aria-label="Отправить"><svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h13M13 6l6 6-6 6"/></svg></button><div id="chat-send-error" class="error" hidden></div></form></section>`;
    s.root=container.querySelector('.chat-screen,.chat-mk');
    const form=s.root.querySelector('#chat-form'),body=form.elements.body;
    body.value=drafts.get(id)||'';
    const grow=()=>{body.style.height='auto';body.style.height=`${Math.min(140,body.scrollHeight)}px`;};grow();
    body.oninput=()=>{drafts.set(id,body.value);grow();};
    // Enter sends on a computer; on a phone Enter makes a new line.
    body.onkeydown=e=>{if(e.key==='Enter'&&!e.shiftKey&&matchMedia('(hover:hover) and (pointer:fine)').matches){e.preventDefault();form.requestSubmit();}};
    s.root.querySelector('#older').onclick=()=>older(s);
    form.onsubmit=e=>{e.preventDefault();send(s);};
    fitViewport();renderMessages(s,true);await loadMessages(s,false);
  }
  const live=s=>screen===s&&s.root?.isConnected&&ctx.view==='chat'&&ctx.session?.user.id===userId;
  async function loadMessages(s,background){
    if(s.loading)return;s.loading=true;
    try{
      const r=await api(scoped(`/messages/threads/${s.id}/messages`));if(!live(s))return;
      const map=new Map(s.messages.map(m=>[m.id,m]));r.messages.forEach(m=>map.set(m.id,m));
      s.messages=[...map.values()].sort((a,b)=>Date.parse(a.createdAt)-Date.parse(b.createdAt)||a.id.localeCompare(b.id));
      if(s.cursor===null&&!s.loadedOnce)s.cursor=r.nextCursor;s.loadedOnce=true;
      renderMessages(s,!background);await markRead(s);
    }catch(error){if(live(s))errorBox(s.root.querySelector('#chat-send-error'),error);}
    finally{s.loading=false;}
  }
  async function older(s){
    if(!s.cursor)return;const b=s.root.querySelector('#older');b.disabled=true;
    try{const r=await api(scoped(`/messages/threads/${s.id}/messages?${new URLSearchParams({before:s.cursor})}`));if(!live(s))return;
      const sc=s.root.querySelector('#chat-scroll'),h=sc.scrollHeight,top=sc.scrollTop;
      s.messages=[...new Map([...r.messages,...s.messages].map(m=>[m.id,m])).values()];s.cursor=r.nextCursor;
      renderMessages(s,false);sc.scrollTop=top+(sc.scrollHeight-h);}
    catch(error){if(live(s))errorBox(s.root.querySelector('#chat-send-error'),error);}
    finally{if(live(s))b.disabled=false;}
  }
  function renderMessages(s,bottom){
    if(!live(s))return;
    const sc=s.root.querySelector('#chat-scroll'),log=s.root.querySelector('#chat-log');
    const near=sc.scrollHeight-sc.clientHeight-sc.scrollTop<120,sig=JSON.stringify(s.messages);
    s.root.querySelector('#older').hidden=!s.cursor;
    if(sig===s.sig&&log.children.length)return;s.sig=sig;
    const t=threads.find(x=>x.id===s.id),names=t?.kind==='studio'&&!staff();
    let day='',out='';
    for(const m of s.messages){
      const d=dateKey(m.createdAt,zone);if(d!==day){day=d;out+=mk?`<center>${esc(dayLabel(m.createdAt))}</center>`:`<div class="day-sep"><span>${esc(dayLabel(m.createdAt))}</span></div>`;}
      if(m.kind==='booking_card'){out+=bookingCardHtml(m,t);continue;}
      const own=m.senderId===userId;
      // ТЗ 16.11.2026: staff share one history with the trainer: studio messages
      // (any administrator) on the right, the trainer's on the left, each signed.
      if(staff()&&t&&t.kind!=='client'){
        const other=t.kind==='studio-client'?t.clientId:t.trainerId,studio=!m.senderId||m.senderId!==other;
        const who=studio?(own?`${m.senderName||'SÕL'} · вы`:(m.senderName||'SÕL')):(m.senderName||'Тренер');
        out+=`<div class="bubble-row ${studio?'own':'their'}${studio&&!own?' colleague':''}" data-message-id="${esc(m.id)}"><div class="bubble"><span class="bubble-name">${esc(who)}</span><p>${esc(m.kind==='text'||m.senderId?m.body:tidy(m.body))}</p><time datetime="${esc(m.createdAt)}">${time(m.createdAt,zone)}</time></div></div>`;
        continue;
      }
      if(mk){out+=`<div class="icebox bubbleSOL ${own?'mineSOL':''}" data-message-id="${esc(m.id)}">${!own&&names?`<b>${esc(m.senderName)}</b>`:''}<span class="mk-pre">${esc(m.kind==='text'||m.senderId?m.body:tidy(m.body))}</span><small>${time(m.createdAt,zone)}</small></div>`;continue;}
      out+=`<div class="bubble-row ${own?'own':'their'}" data-message-id="${esc(m.id)}"><div class="bubble">${!own&&names?`<span class="bubble-name">${esc(m.senderName)}</span>`:''}<p>${esc(m.kind==='text'||m.senderId?m.body:tidy(m.body))}</p><time datetime="${esc(m.createdAt)}">${time(m.createdAt,zone)}</time></div></div>`;
    }
    log.innerHTML=out||`<div class="empty-chat"><p class="muted">${t?.kind==='studio'&&!staff()?'Напишите студии — администратор ответит здесь.':'Сообщений пока нет. Напишите первым.'}</p></div>`;
    if(bottom||near)sc.scrollTop=sc.scrollHeight;
  }
  // Дополнение №3: the reminder card of a booking, drawn from its current
  // state — paid is green, unpaid or partly paid is orange with what is left.
  function bookingCardHtml(m,t){
    const b=m.booking;
    if(!b&&mk)return `<div class="icebox bubbleSOL" data-message-id="${esc(m.id)}">${esc(m.kind==='text'||m.senderId?m.body:tidy(m.body))}</div>`;
    if(!b)return `<div class="bubble-row their" data-message-id="${esc(m.id)}"><div class="bubble"><p>${esc(m.kind==='text'||m.senderId?m.body:tidy(m.body))}</p></div></div>`;
    const day=new Intl.DateTimeFormat('ru-RU',{timeZone:zone,weekday:'short',day:'numeric',month:'long'}).format(new Date(b.startsAt));
    const ended=['cancelled','no_show','reassigned'].includes(b.status);
    const paid=b.balanceDueMinor<=0,partial=!paid&&b.paidMinor>0;
    const tone=ended?'is-off':paid?'is-paid':'is-due';
    const status=b.status==='cancelled'?'Отменено':b.status==='no_show'?'Неявка':b.status==='reassigned'?'Передано другому тренеру'
      :paid?(b.chargeMinor>0?'Оплачено':'Без оплаты'):partial?`Частично · осталось ${money(b.balanceDueMinor)}`:'Не оплачено';
    const trainerView=t?.trainerId===userId,link=`#/bookings/${esc(b.id)}`;
    const payable=trainerView&&!ended&&!paid;
    if(mk)return `<div class="icebox reminderSOL ${paid&&!ended?'':'is-due'}" data-message-id="${esc(m.id)}"><small>Напоминание об аренде <em>${esc(status)}</em></small><b>${esc(day[0].toUpperCase()+day.slice(1))} · ${time(b.startsAt,zone)}–${time(b.endsAt,zone)}</b>${esc(b.roomName)} · ${b.clientCount} ${plural(b.clientCount,'клиент','клиента','клиентов')} · ${money(b.chargeMinor)}<a class="cta primarySOL" href="${link}">Открыть бронирование</a>${payable?`<a class="sbutton" href="${link}?pay=1">Оплатить ${money(b.balanceDueMinor)}</a>`:''}</div>`;
    return `<div class="bubble-row their card-row" data-message-id="${esc(m.id)}"><article class="bk-card ${tone}">
      <header><span class="bk-card-tag">Напоминание об аренде</span><span class="bk-card-status">${esc(status)}</span></header>
      <strong class="bk-card-when">${esc(day)} · ${time(b.startsAt,zone)}–${time(b.endsAt,zone)}</strong>
      <p class="bk-card-meta">${esc(b.roomName)} · ${b.clientCount} ${plural(b.clientCount,'клиент','клиента','клиентов')} · ${money(b.chargeMinor)}</p>
      ${ended?'':paid?'':`<p class="bk-card-due">К оплате: ${money(b.balanceDueMinor)}${partial?` (оплачено ${money(b.paidMinor)})`:''}</p>`}
      <div class="bk-card-actions"><a class="secondary" href="${link}">Открыть бронирование</a>${payable?`<a class="primary" href="${link}?pay=1">Оплатить</a>`:''}</div>
      <time datetime="${esc(m.createdAt)}">${time(m.createdAt,zone)}</time></article></div>`;
  }
  async function markRead(s){
    const latest=s.messages.at(-1);if(!latest||latest.id===s.lastRead||document.hidden||!live(s))return;
    try{await api(scoped(`/messages/threads/${s.id}/read`),{method:'POST',body:{throughMessageId:latest.id}});s.lastRead=latest.id;
      const t=threads.find(x=>x.id===s.id);if(t&&t.unreadCount){t.unreadCount=0;ctx.setMessageCount(threads.reduce((n,x)=>n+(x.unreadCount||0),0));}}
    catch{/* retried by the next poll while the chat stays open */}
  }
  async function send(s){
    if(!live(s))return;
    const form=s.root.querySelector('#chat-form'),field=form.elements.body,text=field.value.trim();
    if(!text||sending.get(s.id)?.pending)return;
    // A repeated tap on the same text reuses the request key: one message on the server.
    let st=sending.get(s.id);if(!st||st.text!==text)st={key:key(),text,pending:false};
    st.pending=true;sending.set(s.id,st);form.setAttribute('aria-busy','true');form.querySelector('.send-btn').disabled=true;clearError(form.querySelector('#chat-send-error'));
    try{
      const r=await api(scoped(`/messages/threads/${s.id}/messages`),{method:'POST',body:{requestKey:st.key,body:text}});
      sending.delete(s.id);if(drafts.get(s.id)?.trim()===text)drafts.delete(s.id);
      const t=threads.find(x=>x.id===s.id);if(t){t.lastMessage=r.message;t.updatedAt=r.message.createdAt;}
      if(live(s)){if(!s.messages.some(m=>m.id===r.message.id))s.messages.push(r.message);if(field.value.trim()===text){field.value='';field.style.height='auto';}renderMessages(s,true);s.lastRead=r.message.id;}
    }catch(error){
      if(live(s))errorBox(form.querySelector('#chat-send-error'),error);else toast('Сообщение не отправлено. Откройте чат и повторите.');
    }finally{st.pending=false;if(live(s)){form.removeAttribute('aria-busy');form.querySelector('.send-btn').disabled=false;}}
  }
  // iPhone: the chat follows the visible area, so the input stays above the keyboard.
  function fitViewport(){
    const vv=window.visualViewport;if(!vv)return;
    const apply=()=>{const root=screen?.root;if(!root?.isConnected||ctx.view!=='chat'){vv.removeEventListener('resize',apply);vv.removeEventListener('scroll',apply);return;}
      document.documentElement.style.setProperty('--vvh',`${vv.height}px`);document.documentElement.style.setProperty('--vvt',`${vv.offsetTop}px`);
      const sc=root.querySelector('#chat-scroll');if(sc&&document.activeElement?.id==='chat-body')sc.scrollTop=sc.scrollHeight;};
    vv.addEventListener('resize',apply);vv.addEventListener('scroll',apply);apply();
  }

  // ---- Notifications ----
  function notificationsMount(container){host=container;container.innerHTML=mk?`<div class="flow">${back('Уведомления','home')}<div id="notifications-error" class="error" hidden></div><div class="practiceSOL" id="notification-list"></div><button id="read-all" class="solLink mk-center" type="button">Отметить все прочитанным</button></div>`:`<section class="page-heading"><div><h1>Уведомления</h1></div></section><div class="list-head"><button id="read-all" class="text-button" type="button">Отметить все прочитанным</button></div><div id="notifications-error" class="error" hidden></div><div id="notification-list" class="notification-list"></div>`;$('#read-all').onclick=async e=>{e.target.disabled=true;try{await api(scoped('/notifications/read'),{method:'POST',body:{}});notifications=notifications.map(n=>({...n,readAt:n.readAt||new Date().toISOString()}));unread=0;ctx.setNotificationCount(0);renderNotifications(true);}catch(error){errorBox($('#notifications-error'),error);}finally{e.target.disabled=false;}};renderNotifications(true);poll();}
  let notificationSignature='';
  function renderNotifications(force){if(!host?.isConnected||ctx.view!=='notifications'||!$('#notification-list'))return;const sig=JSON.stringify(notifications);if(!force&&sig===notificationSignature)return;notificationSignature=sig;$('#notification-list').innerHTML=mk?(notifications.length?`<div class="icebox solBox mk-notes">${notifications.map(n=>`<button type="button" class="solRow${n.readAt?'':' is-new'}" data-notification="${esc(n.id)}"><span><b>${esc(tidy(n.title))}</b><small>${esc(tidy(n.body))}</small><small class="mk-when">${esc(fullDate(n.createdAt,zone))}, ${time(n.createdAt,zone)}</small></span>${arrow()}</button>`).join('')}</div>`:nothing('Пока все спокойно','Здесь появятся изменения ваших бронирований и напоминания.','',dockIcon('chat'))):notifications.length?`<div class="list-card note-list">${notifications.map(n=>`<button type="button" class="note-row ${n.readAt?'read':'unread'}" data-notification="${esc(n.id)}"><span class="note-dot" aria-hidden="true"></span><span class="note-text"><strong>${esc(tidy(n.title))}</strong><span>${esc(tidy(n.body))}</span><time>${esc(fullDate(n.createdAt,zone))}, ${time(n.createdAt,zone)}</time></span><span class="chev" aria-hidden="true">›</span></button>`).join('')}</div>`:'<div class="empty-state"><h2>Пока все спокойно</h2><p>Здесь появятся изменения ваших бронирований и напоминания.</p></div>';$$('[data-notification]').forEach(b=>b.onclick=async()=>{const n=notifications.find(n=>n.id===b.dataset.notification);try{await api(scoped('/notifications/read'),{method:'POST',body:{ids:[n.id]}});n.readAt=new Date().toISOString();}catch(e){toast(e.message);}location.hash=ctx.clientMode?clientLink(n.url):linkifyBooking(n.url);});}
  const clientLink=url=>{const h=linkifyBooking(url);return /^#\/(chat\/[a-zA-Z0-9-]+|sessions|my-trainers|messages)$/.test(h)?h:'#/sessions';};

  // Leaving a chat gives the page its normal layout back.
  window.addEventListener('hashchange',()=>{if(!/^#\/chat\//.test(location.hash)){document.documentElement.classList.remove('in-chat');screen=null;}});
  return {mount,conversation,notificationsMount,poll,start,openClientChat,openTrainerChat};
}
