import {api,scoped,uploadJpeg} from './api.js';
import {medallion} from './maket.js';
import {$,esc,mk,toast,modal,closeModal,errorBox,clearError,avatarHtml} from './ui.js';

// 12.10.2026: the profile photo of any account — from the gallery or the
// camera, a preview, a square crop (drag to move, slider or two fingers to
// zoom), save, replace, delete. The page policy allows no blob: images, so
// the picture is drawn from an ImageBitmap (or a data: URL) onto a canvas.
const OUT=512;

async function loadImage(file){
  if(!file.type.startsWith('image/'))throw new Error('Выберите файл с фотографией.');
  const failed=()=>new Error('Не удалось открыть фото. Попробуйте JPEG или PNG.');
  try{return await createImageBitmap(file,{imageOrientation:'from-image'});}
  catch{
    const url=await new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=()=>reject(failed());r.readAsDataURL(file);});
    return new Promise((resolve,reject)=>{const i=new Image();i.onload=()=>resolve(i);i.onerror=()=>reject(failed());i.src=url;});
  }
}

export function openAvatarEditor(ctx,{onChange=()=>{}}={}){
  const user=ctx.session.user;
  const start=()=>{
    modal('Фото профиля',`<div class="ava-editor"><div class="ava-preview">${mk()?medallion(user.name,user.avatar):avatarHtml(user.avatar,user.name,'ava-xl')}</div>
      <div class="ava-actions"><label class="button primary file-button">Выбрать из галереи<input type="file" accept="image/*" id="ava-pick" hidden></label>
      <label class="button secondary file-button">Сделать фото<input type="file" accept="image/*" capture="user" id="ava-camera" hidden></label>
      ${user.avatar?'<button type="button" class="text-button danger-text" id="ava-remove">Удалить фото</button>':''}</div><div id="ava-error" class="error" hidden></div></div>`);
    const chosen=async e=>{const file=e.target.files[0];if(!file)return;clearError($('#ava-error'));
      try{crop(await loadImage(file));}catch(error){errorBox($('#ava-error'),error);}};
    $('#ava-pick').onchange=chosen;$('#ava-camera').onchange=chosen;
    $('#ava-remove')?.addEventListener('click',async e=>{e.target.disabled=true;
      try{await api(scoped('/me/avatar'),{method:'DELETE'});user.avatar=null;closeModal();toast('Фото удалено.');onChange();}
      catch(error){e.target.disabled=false;errorBox($('#ava-error'),error);}});
  };

  function crop(img){
    const w=img.naturalWidth||img.width,h=img.naturalHeight||img.height;
    if(!w||!h){toast('Не удалось открыть фото.');return;}
    modal('Фото профиля',`<div class="ava-editor"><p class="small muted">Передвиньте фото пальцем и выберите масштаб.</p>
      <div class="ava-crop"><canvas id="ava-canvas" width="560" height="560" aria-label="Предпросмотр фото"></canvas></div>
      <label class="ava-zoom"><span class="sr-only">Масштаб</span><span aria-hidden="true">−</span><input type="range" id="ava-zoom" min="1" max="4" step="0.01" value="1"><span aria-hidden="true">+</span></label>
      <div id="ava-error" class="error" hidden></div>
      <div class="dialog-footer"><button type="button" class="secondary" id="ava-again">Выбрать другое</button><button type="button" class="primary" id="ava-save">Сохранить</button></div></div>`);
    const canvas=$('#ava-canvas'),g=canvas.getContext('2d'),V=canvas.width,base=V/Math.min(w,h);
    let zoom=1,scale=base,ox=(V-w*scale)/2,oy=(V-h*scale)/2;
    const clamp=()=>{ox=Math.min(0,Math.max(V-w*scale,ox));oy=Math.min(0,Math.max(V-h*scale,oy));};
    const draw=()=>{g.clearRect(0,0,V,V);g.drawImage(img,ox,oy,w*scale,h*scale);
      g.save();g.fillStyle='rgba(30,26,22,.45)';g.beginPath();g.rect(0,0,V,V);g.arc(V/2,V/2,V/2-2,0,Math.PI*2,true);g.fill('evenodd');g.restore();};
    const setZoom=z=>{z=Math.min(4,Math.max(1,z));const cx=(V/2-ox)/scale,cy=(V/2-oy)/scale;zoom=z;scale=base*z;ox=V/2-cx*scale;oy=V/2-cy*scale;clamp();draw();$('#ava-zoom').value=String(z);};
    $('#ava-zoom').oninput=e=>setZoom(Number(e.target.value));
    const points=new Map();let pinch=null;
    const ratio=()=>V/canvas.getBoundingClientRect().width;
    canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);points.set(e.pointerId,{x:e.clientX,y:e.clientY});if(points.size===2){const [a,b]=[...points.values()];pinch={d:Math.hypot(a.x-b.x,a.y-b.y),z:zoom};}};
    canvas.onpointermove=e=>{const p=points.get(e.pointerId);if(!p)return;
      if(points.size===2&&pinch){points.set(e.pointerId,{x:e.clientX,y:e.clientY});const [a,b]=[...points.values()];setZoom(pinch.z*Math.hypot(a.x-b.x,a.y-b.y)/pinch.d);return;}
      const k=ratio();ox+=(e.clientX-p.x)*k;oy+=(e.clientY-p.y)*k;points.set(e.pointerId,{x:e.clientX,y:e.clientY});clamp();draw();};
    const up=e=>{points.delete(e.pointerId);if(points.size<2)pinch=null;};
    canvas.onpointerup=up;canvas.onpointercancel=up;
    canvas.onwheel=e=>{e.preventDefault();setZoom(zoom*(e.deltaY<0?1.06:1/1.06));};
    draw();
    $('#ava-again').onclick=()=>{img.close?.();start();};
    $('#ava-save').onclick=async e=>{const button=e.currentTarget;button.disabled=true;clearError($('#ava-error'));
      try{
        const out=document.createElement('canvas');out.width=OUT;out.height=OUT;const f=OUT/V;
        const o=out.getContext('2d');o.fillStyle='#f4f1e9';o.fillRect(0,0,OUT,OUT);o.drawImage(img,ox*f,oy*f,w*scale*f,h*scale*f);
        let blob=null;for(const q of [0.86,0.75,0.6]){blob=await new Promise(r=>out.toBlob(r,'image/jpeg',q));if(blob&&blob.size<=580000)break;}
        if(!blob)throw new Error('Не удалось подготовить фото.');
        const r=await uploadJpeg(scoped('/me/avatar'),blob);
        user.avatar=r.avatar;img.close?.();closeModal();toast('Фото сохранено.');onChange();
      }catch(error){button.disabled=false;errorBox($('#ava-error'),error);}};
  }
  start();
}
