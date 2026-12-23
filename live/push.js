import {api,scoped} from './api.js';

// Stage 7: push notifications on this device (iPhone only from the app
// installed on the Home Screen, iOS 16.4+; Android and desktop in the browser).
export const isIos=()=>!/Android/i.test(navigator.userAgent)&&(/iPad|iPhone|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1));
// The Android app (TWA) opens /app.html?source=twa; remember it for the session.
try{if(new URLSearchParams(location.search).get('source')==='twa'||document.referrer.startsWith('android-app://'))sessionStorage.setItem('sol-twa','1');}catch{}
export const isStandalone=()=>matchMedia('(display-mode: standalone)').matches||navigator.standalone===true||(()=>{try{return sessionStorage.getItem('sol-twa')==='1';}catch{return false;}})();
const supported=()=>'serviceWorker' in navigator&&'PushManager' in window&&'Notification' in window;
const keyBytes=base64=>{const pad='='.repeat((4-base64.length%4)%4);const raw=atob((base64+pad).replace(/-/g,'+').replace(/_/g,'/'));return Uint8Array.from(raw,c=>c.charCodeAt(0));};
async function current(){const reg=await navigator.serviceWorker.ready;return {reg,sub:await reg.pushManager.getSubscription()};}

/** 'unsupported' | 'install-first' | 'unavailable' | 'denied' | 'off' | 'on' */
export async function pushState(){
  if(isIos()&&!isStandalone())return 'install-first';
  if(!supported())return 'unsupported';
  const config=await api(scoped('/push-config'));
  if(!config.available)return 'unavailable';
  if(Notification.permission==='denied')return 'denied';
  const {sub}=await current();
  return sub&&Notification.permission==='granted'?'on':'off';
}
export async function enablePush(){
  const config=await api(scoped('/push-config'));
  if(!config.available)throw new Error('Уведомления на телефон пока недоступны.');
  const permission=await Notification.requestPermission();
  if(permission!=='granted')throw new Error('Уведомления не разрешены. Разрешите их в настройках телефона для SÕL.');
  const {reg,sub:old}=await current();
  const sub=old||await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:keyBytes(config.publicKey)});
  const json=sub.toJSON();
  await api(scoped('/push-subscriptions'),{method:'POST',body:{endpoint:json.endpoint,keys:json.keys,...(json.expirationTime!==undefined?{expirationTime:json.expirationTime}:{})}});
}
export async function disablePush(){
  const {sub}=await current();if(!sub)return;
  try{await api(scoped('/push-subscriptions/remove'),{method:'POST',body:{endpoint:sub.endpoint}});}finally{await sub.unsubscribe().catch(()=>{});}
}
export const testPush=()=>api(scoped('/push-subscriptions/test'),{method:'POST',body:{}});
