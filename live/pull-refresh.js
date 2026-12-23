// ТЗ 14.11.2026: pull down from the top of the page to refresh the screen.
// The current section and date stay; inner scrolled areas and open dialogs are left alone.
export function initPullToRefresh(refresh){
  const bar=document.createElement('div');bar.className='ptr';bar.setAttribute('aria-hidden','true');bar.innerHTML='<i></i>';document.body.append(bar);
  let start=null,pull=0,busy=false;const LIMIT=70;
  const scrolledInside=el=>{for(let n=el;n&&n!==document.body;n=n.parentElement){if(n.scrollTop>0)return true;}return false;};
  addEventListener('touchstart',e=>{
    if(busy||e.touches.length!==1||scrollY>0||document.querySelector('dialog[open]')||document.documentElement.classList.contains('in-chat')||scrolledInside(e.target)){start=null;return;}
    start=e.touches[0].clientY;pull=0;
  },{passive:true});
  addEventListener('touchmove',e=>{
    if(start==null)return;pull=Math.max(0,e.touches[0].clientY-start);
    if(pull<=0){bar.style.transform='';return;}
    const d=Math.min(pull*0.5,LIMIT)+24;bar.style.transform=`translate(-50%,${d}px)`;bar.classList.toggle('ready',pull*0.5>=LIMIT*0.8);
  },{passive:true});
  addEventListener('touchend',async()=>{
    if(start==null)return;const go=pull*0.5>=LIMIT*0.8;start=null;
    if(!go){bar.style.transform='';bar.classList.remove('ready');return;}
    busy=true;bar.classList.add('spin');bar.style.transform=`translate(-50%,${LIMIT*0.7+24}px)`;
    try{await refresh();}catch{}finally{setTimeout(()=>{bar.classList.remove('spin','ready');bar.style.transform='';busy=false;},350);}
  });
}
