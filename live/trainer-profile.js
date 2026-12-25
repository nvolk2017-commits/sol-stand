import {api,scoped} from './api.js';
import {$,$$,esc,money,modal,closeModal,errorBox} from './ui.js';
import {back,flow,rows,arrow,icon,brandmark,medallion,passTile,rayUnit} from './maket.js';

// ТЗ 25.12.2026, раздел 7: профиль тренера — карточка, анкета, «Моя практика», «Финансы и лояльность», абонемент, «Аккаунт».
// Каждый раздел открывается своим экраном со стрелкой назад.
export const SECTIONS={anketa:'Моя анкета',bookings:'Мои бронирования',residency:'Резидентство',clients:'Клиенты',wallet:'Кошелек',subscriptions:'Абонементы',luchi:'Мои лучи',history:'История',settings:'Настройки',faq:'Помощь',documents:'Документы'};
const ALIAS={notifications:'settings',help:'faq'};

export function createTrainerProfile(ctx,mounts){
  const zone=ctx.config.studio.timezone,currency=ctx.config.currencyCode;
  // The figures of the cards: kept between visits so that the page keeps its height and the place where it was left.
  let sum={},owner=null,scroll=0,redraw=null,loading=null;
  const num=v=>new Intl.NumberFormat('ru-RU',{maximumFractionDigits:2}).format(v);
  async function load(){
    const me=ctx.session?.user?.id,take=async(k,path,map)=>{try{const v=map(await api(scoped(path),{quietAuth:true}));if(owner===me)sum={...sum,[k]:v};}catch{/* the card stays without its figure, the section itself shows the error */}};
    if(owner!==me){sum={};owner=me;scroll=0;}
    if(loading)return loading;
    return loading=Promise.all([take('anketa','/trainer-profile',r=>({live:r.profile.catalogVisible&&!r.profile.studioHidden,url:r.profile.publicUrl,percent:r.profile.completenessPercent??null})),take('deposit','/wallets/me',r=>r.wallet.depositMinor),
      take('subs','/trainer-subscriptions',r=>r.subscriptions),take('luchi','/loyalty/me',r=>r.enabled?r.balance:null)]).finally(()=>{loading=null;});
  }
  const row=(k,name)=>[{faq:'help',documents:'docs',bookings:'book',residency:'res'}[k]||k,name||SECTIONS[k],`#/profile?tab=${k}`];
  let side=0,job;
  // Стеклянная линза над «Депозит» и «Мои лучи»: тянется в сторону, вертикальное движение раздел не открывает.
  const lens=()=>`<div class="finGlass finOne glide" id="pf-lens" style="--pos:${side*100}%"><i aria-hidden="true"></i><button type="button" data-lens="0" aria-label="Кошелек, депозит ${sum.deposit===undefined?'загружается':money(sum.deposit)}"><span>Депозит ${arrow()}</span><b>${sum.deposit===undefined?'…':money(sum.deposit)}</b></button><button type="button" data-lens="1"${sum.luchi===null?' disabled':''}><span>Мои лучи ${arrow()}</span><b>${sum.luchi===undefined?'…':sum.luchi===null?'Скоро':`${num(sum.luchi)}${rayUnit}`}</b></button></div>`;
  function wireLens(){
    const el=$('#pf-lens');if(!el)return;let g=null,skip=false;
    const slide=x=>el.style.setProperty('--pos',`${100*Math.min(1,Math.max(0,x))}%`);
    el.onpointerdown=e=>{if(e.isPrimary===false||e.button!==0)return;clearTimeout(job);skip=false;g={id:e.pointerId,x:e.clientX,y:e.clientY,w:(el.clientWidth-10)/2,offset:side};};
    el.onpointermove=e=>{if(!g||e.pointerId!==g.id)return;const dx=e.clientX-g.x;
      if(!g.active){if(Math.abs(dx)<5||Math.abs(dx)<Math.abs(e.clientY-g.y))return;g.active=true;el.setPointerCapture(g.id);el.classList.add('sliding');}
      g.value=g.offset+dx/g.w;slide(g.value);};
    const end=cancel=>e=>{if(!g||e.pointerId!==g.id)return;const x=g;g=null;el.classList.remove('sliding');if(x.active){skip=true;if(!cancel)side=Number(x.value>=.5);}slide(side);};
    el.onpointerup=end(false);el.onpointercancel=end(true);
    $$('[data-lens]',el).forEach(b=>b.onclick=e=>{if(skip&&e.detail){skip=false;return;}clearTimeout(job);const n=Number(b.dataset.lens),moving=side!==n;side=n;slide(n);
      job=setTimeout(()=>{if(el.isConnected)location.hash=`#/profile?tab=${n?'luchi':'wallet'}`;},moving&&!matchMedia('(prefers-reduced-motion: reduce)').matches?300:0);});
  }
  const status=()=>sum.anketa===undefined?'&nbsp;':sum.anketa.live?'В каталоге':'Скрыта';
  function html(){const u=ctx.session.user;
    return `<div class="plans accountPage solCrystal"><div class="profileTop"><button type="button" class="pickAvatar" id="avatar-open" aria-label="${u.avatar?'Заменить фото профиля':'Добавить фото профиля'}">${medallion(u.name,u.avatar)}</button><a class="accountName" href="#/profile-edit" aria-label="Изменить профиль"><span>${esc(u.name)}<small>${u.phone?esc(u.phone):'Телефон не указан'}${u.email?`<br>${esc(u.email)}`:''}</small></span><i class="arr">${icon('edit')}</i></a></div>
      <div class="profileRent"><a class="rent" href="#/profile?tab=anketa" aria-label="Изменить анкету">${brandmark}<div class="label" id="pf-state">${status()}</div><h2>МОЯ АНКЕТА</h2><span class="time" aria-hidden="true">&nbsp;</span><span class="lensArrow" aria-hidden="true">→</span></a><a class="profileEye" href="#/preview">${icon('eye')}Посмотреть глазами клиента</a></div>
      <h2>Моя практика</h2>${rows([row('bookings','Бронирования'),row('residency'),row('clients')])}
      <h2>Финансы и лояльность</h2><div id="pf-money">${lens()}</div><div id="pf-pass">${passTile(sum.subs)}</div>
      <h2>Аккаунт</h2>${rows([row('history'),row('settings'),row('faq'),row('documents')])}
      <button type="button" class="accountExit" id="logout">Выйти из аккаунта</button></div>`;}
  function wire(){
    $('#avatar-open').onclick=()=>ctx.openAvatar?ctx.openAvatar():ctx.navigate('profile-edit');wireLens();
    $('#logout').onclick=()=>{modal('Выйти из аккаунта?','<p>Чтобы вернуться, понадобятся почта и пароль.</p><div id="profile-error" class="error" hidden></div><div class="opts"><button type="button" class="accountExit" id="logout-yes">Выйти</button><button type="button" class="sbutton" id="logout-no">Остаться</button></div>');
      $('#logout-no').onclick=closeModal;$('#logout-yes').onclick=async e=>{e.target.disabled=true;try{await api('/auth/logout',{method:'POST'});closeModal();ctx.signOut('Вы вышли из аккаунта.');}catch(error){errorBox($('#profile-error'),error);e.target.disabled=false;}};};
  }
  function mount(container){
    const asked=ALIAS[ctx.routeQuery?.get('tab')]||ctx.routeQuery?.get('tab');
    if(owner!==ctx.session.user.id){sum={};owner=ctx.session.user.id;scroll=0;}
    if(SECTIONS[asked]){
      container.innerHTML=flow(`${back(SECTIONS[asked])}<div class="practiceSOL" id="tp-tab" data-tab="${asked}"></div>`);redraw=null;mounts[asked]($('#tp-tab'));return;
    }
    container.innerHTML=html();const host=container.firstElementChild;wire();window.scrollTo(0,scroll);
    redraw=()=>{if(!container.contains(host))return false;const put=(id,v)=>{const el=$(id);if(el&&el.dataset.html!==v){el.innerHTML=v;el.dataset.html=v;return true;}};put('#pf-state',status());put('#pf-pass',passTile(sum.subs));if(put('#pf-money',lens()))wireLens();return true;};
    load().then(()=>redraw?.());
  }
  // The figures follow the data: on return to the app and once a minute while the profile is open.
  const refresh=()=>{if(!document.hidden&&ctx.session&&redraw?.())load().then(()=>redraw?.());};
  document.addEventListener('visibilitychange',refresh);setInterval(refresh,60_000);
  window.addEventListener('scroll',()=>{if($('.accountPage'))scroll=window.scrollY;},{passive:true});
  return {mount};
}
