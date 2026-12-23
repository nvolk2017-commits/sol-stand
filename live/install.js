import {$,toast,CLOSE_ICON} from './ui.js';
import {isIos,isStandalone,pushState,enablePush} from './push.js';
import {detectBrowser,installGuide} from './install-guide.js';

// Stage 7: one quiet banner under the header — install the app on a phone,
// then (inside the installed app) turn on push notifications. Dismissal is
// remembered per device.
let deferredPrompt=null;
globalThis.addEventListener?.('beforeinstallprompt',event=>{event.preventDefault();deferredPrompt=event;});
const seen=key=>{try{return localStorage.getItem(key)==='1';}catch{return false;}};
const remember=key=>{try{localStorage.setItem(key,'1');}catch{}};
const mobile=()=>matchMedia('(max-width: 900px)').matches&&(navigator.maxTouchPoints>0||isIos());

export async function mountAppBanner(){
  const box=$('#app-banner');if(!box)return;
  const show=(key,html,bind)=>{box.innerHTML=`<div class="app-banner-text">${html}</div><button type="button" class="icon-button close-btn" aria-label="Скрыть подсказку" data-dismiss>${CLOSE_ICON}</button>`;box.hidden=false;
    box.querySelector('[data-dismiss]').onclick=()=>{remember(key);box.hidden=true;};bind?.(box,()=>{remember(key);box.hidden=true;});};
  if(!isStandalone()){
    if(!mobile()||seen('sol-banner-install'))return;
    const guide=installGuide(detectBrowser({ua:navigator.userAgent,platform:navigator.platform,touchPoints:navigator.maxTouchPoints}));
    return show('sol-banner-install',`<strong>${guide.title}.</strong>${deferredPrompt?' <button type="button" class="text-button" data-install>Установить</button>':`<ol class="banner-steps">${guide.steps.map(x=>`<li>${x}</li>`).join('')}</ol>${guide.note?`<span class="small muted">${guide.note}</span>`:''}`}${guide.apk?` <a class="text-button" href="${guide.apk}" download>Или скачайте приложение для Android</a>`:''}`,
      (el,close)=>el.querySelector('[data-install]')?.addEventListener('click',async()=>{deferredPrompt.prompt();const choice=await deferredPrompt.userChoice;deferredPrompt=null;if(choice.outcome==='accepted')close();}));
  }
  if(seen('sol-banner-push'))return;
  let state;try{state=await pushState();}catch{return;}
  if(state!=='off')return;
  show('sol-banner-push',`<strong>Включите уведомления</strong> — напоминания о бронях и ответы студии будут приходить на телефон. <button type="button" class="text-button" data-push>Включить</button>`,
    (el,close)=>el.querySelector('[data-push]').addEventListener('click',async()=>{try{await enablePush();toast('Уведомления включены.');close();}catch(error){toast(error.message);}}));
}
