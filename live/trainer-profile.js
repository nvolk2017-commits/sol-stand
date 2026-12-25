import {api,scoped} from './api.js';
import {$,$$,esc,money,plural,backButton,errorBox} from './ui.js';

// ТЗ 24.12.2026 «Переработка профиля тренера»: on a phone — the page with every section, each opens on its own screen;
// on a wide screen — the same groups as a menu on the left and the section on the right. No row of tabs any more.
const svg=(d,size=24)=>`<svg viewBox="0 0 24 24" width="${size}" height="${size}" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const ICON={anketa:'<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="8.5" cy="10.5" r="2"/><path d="M5.8 15.8c.5-1.4 1.5-2 2.7-2s2.2.6 2.7 2M14.5 10h3.5M14.5 14h3.5"/>',
  bookings:'<rect x="4" y="5.5" width="16" height="14.5" rx="2"/><path d="M4 10h16M8.5 3.5v3.5M15.5 3.5v3.5M8 13.5h2.5M13.5 13.5H16M8 16.8h2.5"/>',
  residency:'<rect x="4" y="5.5" width="16" height="14.5" rx="2"/><path d="M4 10h16M8.5 3.5v3.5M15.5 3.5v3.5M9 15l2.2 2.2L15.2 13"/>',
  clients:'<circle cx="9" cy="8.5" r="3"/><path d="M3.5 19c0-3.2 2.3-5 5.5-5s5.5 1.8 5.5 5M15.5 6.2a2.6 2.6 0 0 1 0 5M17 14.4c2.2.5 3.5 2 3.5 4.6"/>',
  wallet:'<rect x="3" y="6" width="18" height="13" rx="2.5"/><path d="M21 10.5h-4.5a2 2 0 0 0 0 4H21M17 12.5h.01"/>',
  subscriptions:'<path d="M4 7h16v3.6a1.9 1.9 0 0 0 0 3.8V18H4v-3.6a1.9 1.9 0 0 0 0-3.8Z"/><path d="M9.5 7v2M9.5 11.5v2M9.5 16v2"/>',
  luchi:'<circle cx="12" cy="12" r="3.6"/><path d="M12 3v3.2M12 17.8V21M3 12h3.2M17.8 12H21M5.6 5.6l2.3 2.3M16.1 16.1l2.3 2.3M18.4 5.6l-2.3 2.3M7.9 16.1l-2.3 2.3"/>',
  history:'<path d="M4.5 12a7.8 7.8 0 1 1 2.3 5.5"/><path d="M4 8v4h4M12 8v4.3l2.8 1.7"/>',
  settings:'<path d="M4 7.5h9M17 7.5h3M4 16.5h3M11 16.5h9"/><circle cx="15" cy="7.5" r="2"/><circle cx="9" cy="16.5" r="2"/>',
  help:'<circle cx="12" cy="12" r="8.5"/><path d="M9.7 9.6a2.4 2.4 0 1 1 3.5 2.2c-.8.4-1.2.9-1.2 1.7M12 16.4h.01"/>',
  documents:'<rect x="6" y="3.5" width="12" height="17" rx="2"/><path d="M9 8.5h6M9 12h6M9 15.5h4"/>',
  pencil:'<path d="M4 20h4L19 9l-4-4L4 16v4Z"/><path d="m13.5 6.5 4 4"/>',eye:'<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z"/><circle cx="12" cy="12" r="3"/>',go:'<path d="m9.5 5.5 6.5 6.5-6.5 6.5"/>'};
const GO=`<span class="pf-go">${svg(ICON.go,20)}</span>`;
export const SECTIONS={anketa:'Моя анкета',bookings:'Бронирования',residency:'Резидентство',clients:'Клиенты',wallet:'Кошелёк',subscriptions:'Абонементы',luchi:'Лучи',history:'История',settings:'Настройки',faq:'Помощь',documents:'Документы'};
const GROUPS=[['Моя практика',['bookings','residency','clients']],['Финансы и лояльность',['wallet','subscriptions','luchi']],['',['history','settings','faq','documents']]];
const ALIAS={notifications:'settings',help:'faq'};
const WIDE='(min-width:900px)';

export function createTrainerProfile(ctx,mounts){
  const zone=ctx.config.studio.timezone,currency=ctx.config.currencyCode;
  // The figures of the cards: kept between visits so that the page keeps its height and the place where it was left.
  let sum={},owner=null,scroll=0,redraw=null,loading=null;
  const num=v=>new Intl.NumberFormat('ru-RU',{maximumFractionDigits:2}).format(v);
  const until=iso=>new Intl.DateTimeFormat('ru-RU',{day:'numeric',month:'long',hour:'2-digit',minute:'2-digit',hourCycle:'h23',timeZone:zone}).format(new Date(iso)).replace(' в ',', ');
  async function load(){
    const me=ctx.session?.user?.id,take=async(k,path,map)=>{try{const v=map(await api(scoped(path),{quietAuth:true}));if(owner===me)sum={...sum,[k]:v};}catch{/* the card stays without its figure, the section itself shows the error */}};
    if(owner!==me){sum={};owner=me;scroll=0;}
    if(loading)return loading;
    return loading=Promise.all([take('anketa','/trainer-profile',r=>({live:r.profile.catalogVisible&&!r.profile.studioHidden,url:r.profile.publicUrl,percent:r.profile.completenessPercent??null})),take('deposit','/wallets/me',r=>r.wallet.depositMinor),
      take('subs','/trainer-subscriptions',r=>r.subscriptions.filter(s=>['active','scheduled','frozen'].includes(s.status)).length),take('luchi','/loyalty/me',r=>r.enabled?r.balance:null),
      take('presale','/residency/me',r=>r.enabled&&r.current?.open?r.current.openAt:null)]).finally(()=>{loading=null;});
  }
  const presaleOpen=()=>sum.presale&&Date.parse(sum.presale)>Date.now();
  const subsWord=n=>plural(n,'действующий','действующих','действующих');
  const presaleLines=()=>presaleOpen()?`<span class="pf-open"><i aria-hidden="true"></i>Предзапись открыта</span><span class="pf-sub">До ${esc(until(sum.presale))}</span>`:'';
  const badge=()=>sum.anketa?`<span class="pf-badge${sum.anketa.live?' is-live':''}">${sum.anketa.live?'В каталоге':'Не опубликована'}</span>`:'';
  const headCard=u=>`<section class="tp-card"><button type="button" class="tp-photo" id="avatar-open" aria-label="${u.avatar?'Заменить фото':'Добавить фото'}">${ctx.avatarHtml?ctx.avatarHtml(u,'large'):`<span class="avatar large" aria-hidden="true">${esc(u.name?.[0]||'S')}</span>`}</button><div class="tp-who"><h1 class="tp-name">${esc(u.name)}</h1><span class="tp-line">${u.phone?esc(u.phone):'Телефон не указан'}</span>${u.email?`<span class="tp-line">${esc(u.email)}</span>`:''}</div><a class="tp-edit" href="#/profile-edit" aria-label="Редактировать личные данные">${svg(ICON.pencil,22)}</a></section>`;
  const href=k=>`#/profile?tab=${k}`;
  const row=k=>`<a class="pf-row" href="${href(k)}"><span class="pf-ico">${svg(ICON[k==='faq'?'help':k])}</span><span class="pf-text"><strong>${SECTIONS[k]}</strong>${k==='residency'?presaleLines():''}</span>${GO}</a>`;
  function menuHtml(){
    const a=sum.anketa,subs=sum.subs;
    return `<section class="pf-anketa"><a class="pf-cover" href="${href('anketa')}" aria-label="Моя анкета: редактировать"></a><div class="pf-top"><span class="pf-ico">${svg(ICON.anketa,28)}</span>${badge()}</div><h2>Моя анкета</h2>
        ${a?.percent==null?'':`<div class="pf-fill"><span>Заполненность анкеты</span><strong>${a.percent}%</strong><div class="pf-meter" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${a.percent}" aria-label="Заполненность анкеты"><i style="width:${a.percent}%"></i></div></div>`}
        ${a&&!a.live?`<a class="pf-act" href="${href('anketa')}">${svg(ICON.pencil,20)}Продолжить заполнение</a>`:`<a class="pf-act" href="${a?esc(new URL(a.url).pathname):href('anketa')}">${svg(ICON.eye,20)}Посмотреть глазами клиента</a>`}</section>
      <h2 class="pf-group">Моя практика</h2><nav class="pf-list" aria-label="Моя практика">${GROUPS[0][1].map(row).join('')}</nav>
      <h2 class="pf-group">Финансы и лояльность</h2><div class="pf-money">
        <a class="pf-card is-wide" href="${href('wallet')}"><span class="pf-top"><span class="pf-ico">${svg(ICON.wallet)}</span><strong>Кошелёк</strong>${GO}</span><b class="pf-num">${sum.deposit===undefined?'&nbsp;':money(sum.deposit,currency)}</b><span class="pf-sub">Депозит</span></a>
        <a class="pf-card" href="${href('subscriptions')}"><span class="pf-top"><span class="pf-ico">${svg(ICON.subscriptions)}</span>${GO}</span><strong>Абонементы</strong>${subs===0?'<span class="pf-sub is-none">Нет действующих абонементов</span>':`<b class="pf-num">${subs??'&nbsp;'}</b><span class="pf-sub">${subs?subsWord(subs):'&nbsp;'}</span>`}</a>
        <a class="pf-card is-sun" href="${href('luchi')}"><span class="pf-top"><span class="pf-ico">${svg(ICON.luchi)}</span>${GO}</span><strong>Лучи</strong><b class="pf-num">${sum.luchi==null?'&nbsp;':num(sum.luchi)}</b><span class="pf-sub">${sum.luchi===null?'':'на балансе'}</span></a></div>
      <nav class="pf-list pf-last" aria-label="Ещё">${GROUPS[2][1].map(row).join('')}</nav>`;
  }
  const sideNote={residency:presaleLines,wallet:()=>sum.deposit===undefined?'':`<span class="pf-sub">${money(sum.deposit,currency)}</span>`,subscriptions:()=>sum.subs===undefined?'':`<span class="pf-sub">${sum.subs?`${sum.subs} ${subsWord(sum.subs)}`:'Нет действующих'}</span>`,luchi:()=>sum.luchi==null?'':`<span class="pf-sub">${num(sum.luchi)} на балансе</span>`};
  const sideRow=(k,tab)=>`<a class="pf-side-row${k==='anketa'?' is-main':''}" href="${href(k)}" data-side="${k}"${k===tab?' aria-current="page"':''}><span class="pf-ico">${svg(ICON[k==='faq'?'help':k],22)}</span><span class="pf-text"><strong>${SECTIONS[k]}</strong><span data-note="${k}">${sideNote[k]?.()||''}</span></span></a>`;
  const sideHtml=tab=>`${sideRow('anketa',tab)}${GROUPS.map(([title,keys])=>`<div class="pf-side-group${title?'':' is-quiet'}">${title?`<h2 class="pf-group">${title}</h2>`:''}${keys.map(k=>sideRow(k,tab)).join('')}</div>`).join('')}`;
  const LOGOUT='<div id="profile-error" class="error" hidden></div><button type="button" class="pf-logout" id="logout">Выйти из аккаунта</button>';
  function wire(){
    if($('#avatar-open'))$('#avatar-open').onclick=()=>ctx.openAvatar?ctx.openAvatar():ctx.navigate('profile-edit');
    if($('#logout'))$('#logout').onclick=async e=>{e.target.disabled=true;try{await api('/auth/logout',{method:'POST'});ctx.signOut('Вы вышли из аккаунта.');}catch(error){errorBox($('#profile-error'),error);e.target.disabled=false;}};
  }
  const section=(tab,host)=>{host.innerHTML='';host.dataset.tab=tab;mounts[tab](host);};

  function mount(container){
    const wide=matchMedia(WIDE).matches,asked=ALIAS[ctx.routeQuery?.get('tab')]||ctx.routeQuery?.get('tab'),known=Boolean(SECTIONS[asked]);
    if(owner!==ctx.session.user.id){sum={};owner=ctx.session.user.id;scroll=0;}
    if(wide){
      let tab=known?asked:'anketa';
      container.innerHTML=`<div class="pf-wide">${headCard(ctx.session.user)}<aside class="pf-side"><nav aria-label="Разделы профиля">${sideHtml(tab)}</nav>${LOGOUT}</aside><section class="pf-main"><header class="pf-main-head"><h2 id="pf-title" tabindex="-1">${SECTIONS[tab]}</h2><span id="pf-badge">${tab==='anketa'?badge():''}</span></header><div id="tp-tab" class="tp-tab"></div></section></div>`;
      const notes=()=>{$$('[data-note]',container).forEach(x=>{x.innerHTML=sideNote[x.dataset.note]?.()||'';});$('#pf-badge').innerHTML=tab==='anketa'?badge():'';};
      const open=(k,push)=>{tab=k;$$('[data-side]',container).forEach(a=>a.dataset.side===k?a.setAttribute('aria-current','page'):a.removeAttribute('aria-current'));$('#pf-title').textContent=SECTIONS[k];notes();section(k,$('#tp-tab'));
        if(push){ctx.routeQuery=new URLSearchParams({tab:k});if($('.pf-main').getBoundingClientRect().top<0)$('.pf-main').scrollIntoView({block:'start'});}load().then(()=>{if(container.contains(host))notes();});};
      const host=$('.pf-wide',container);
      // The menu stays in its place: only the right part changes; «Назад» of the browser goes through the usual route.
      $$('[data-side]',container).forEach(a=>a.onclick=e=>{if(e.metaKey||e.ctrlKey||e.shiftKey)return;e.preventDefault();if(a.dataset.side===tab)return;ctx.pushRoute(a.getAttribute('href'));open(a.dataset.side,true);});
      redraw=()=>container.contains(host)?(notes(),true):false;
      open(tab,false);wire();
    }else if(known){
      container.innerHTML=`<div class="pf-page"><div class="title-row">${backButton('profile')}<h1>${SECTIONS[asked]}</h1></div><div id="tp-tab" class="tp-tab"></div></div>`;
      redraw=null;section(asked,$('#tp-tab'));
    }else{
      container.innerHTML=`<div class="pf-home">${headCard(ctx.session.user)}<div id="pf-menu">${menuHtml()}</div>${LOGOUT}</div>`;
      const host=$('.pf-home',container);wire();window.scrollTo(0,scroll);
      redraw=()=>{if(!container.contains(host))return false;const html=menuHtml(),menu=$('#pf-menu');if(menu.dataset.html!==html){menu.innerHTML=html;menu.dataset.html=html;}return true;};
      load().then(()=>redraw?.());
    }
  }
  // The figures follow the data: on return to the app and once a minute while the profile is open.
  const refresh=()=>{if(!document.hidden&&ctx.session&&redraw?.())load().then(()=>redraw?.());};
  document.addEventListener('visibilitychange',refresh);setInterval(refresh,60_000);
  window.addEventListener('scroll',()=>{if($('.pf-home'))scroll=window.scrollY;},{passive:true});
  // Turning a tablet changes the layout; what is being typed is not lost while the layout stays the same.
  matchMedia(WIDE).addEventListener('change',()=>{if(ctx.session&&ctx.view==='profile'&&$('#main .pf-wide,#main .pf-home,#main .pf-page'))mount($('#main'));});
  return {mount};
}
