import {api,scoped} from './api.js';
import {$,esc,modal,closeModal,toast} from './ui.js';
import {qrSvg} from './qr.js';

// ТЗ 25.12.2026, раздел 8: «Мой QR-код». В коде только адрес опубликованной анкеты — без телефона, почты и баланса.
export async function openMyQR(ctx){
  let live=true;modal('Мой QR-код','<div class="mk-load" role="status"><i aria-hidden="true"></i>Готовим код…</div>',{onClose:()=>{live=false;}});
  const put=html=>{$('.mk-load,.mk-qr',$('#dialog-body'))?.remove();$('#dialog-body').insertAdjacentHTML('beforeend',`<div class="mk-qr" style="text-align:center">${html}</div>`);};
  let p;try{p=(await api(scoped('/trainer-profile'))).profile;}catch(e){if(!live)return;put(`<p role="alert">${esc(e.message)}</p><button type="button" class="sbutton" id="qr-again">Повторить</button>`);$('#qr-again').onclick=()=>openMyQR(ctx);return;}
  if(!live)return;
  if(!p.catalogVisible||p.studioHidden){
    put(`<p>${p.studioHidden?'Студия временно скрыла анкету. Код заработает, когда анкету снова откроют. Напишите администратору.':'Ваша анкета сейчас скрыта. Включите показ клиентам, и код начнет открывать ее.'}</p><button type="button" class="cta" id="qr-open">${p.studioHidden?'Написать в студию':'Настройки публикации'}</button>`);
    $('#qr-open').onclick=()=>{closeModal();location.hash=p.studioHidden?'#/messages':'#/profile?tab=anketa';};return;
  }
  const url=window.solStandCard?.(p.publicUrl)||p.publicUrl,shown=url.replace(/^https?:\/\//,'');
  put(`<div style="width:min(264px,100%);margin:16px auto;padding:10px;border-radius:20px;background:#fff;box-sizing:border-box">${qrSvg(url,{px:244,color:'#3a0510'}).replace('QR-код ссылки на оплату','QR-код вашей анкеты').replace('width="244" height="244"','style="display:block;width:100%;height:auto;stroke:none"')}</div><p>Код открывает вашу анкету для клиентов.</p><a class="mk-qr-link" href="${esc(url)}" target="_blank" rel="noopener" style="display:block;font-size:13px;line-height:1.5;overflow-wrap:anywhere;text-decoration:underline;text-underline-offset:3px">${esc(shown)}</a><button type="button" class="sbutton" id="qr-copy" style="margin:16px auto 0">Скопировать ссылку</button>`);
  $('#qr-copy').onclick=async()=>{try{await navigator.clipboard.writeText(url);toast('Ссылка скопирована.');}catch{const r=document.createRange();r.selectNodeContents($('.mk-qr-link'));const s=getSelection();s.removeAllRanges();s.addRange(r);toast('Скопируйте выделенную ссылку.');}};
}
