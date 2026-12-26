// Жидкое стекло (просьба 26.12.2026): преломление у краев каждой стеклянной детали.
// Оптику считает millkivey/liquid-glass 1.4.1 (MIT, vendor/liquid-glass.min.js); здесь — что считать стеклом.
// Вид (толщина, кромка, цвет) задан переменными --glass-* в glass.css. Если библиотека не загрузилась, остается прежний вид.
const GLASS=['main>nav','.roundGlass','header .pair button','.rh .arr','.rent','.pass','.morepass','.gift','.bfilter','.switchSOL','.waiting','.bres','.goodSOL','.vipGlass','.finGlass','.solBox','.resCard','.resAbout','.icebox','.hallcaption','.round','.pselect','.profileEye','.cta','.sbutton','.tag',
  // клиент, администратор и владелец
  '.app-header nav','.header-bell','.back-btn','.close-btn','.icon-button','.home-card','.kpi','.session-card','.lc-item','.card:not(:has(input,select,textarea,.card))','.segmented','.settings-tabs','.tabs','.seg','.pp-switch','button.primary','a.button.primary','button.secondary','a.button.secondary','.shift-cta','.lc-buy'].join(',');
const NEAR='60% 0px';
let near=null,started=false;
const root=document.documentElement;
function find(node){
  if(node.nodeType!==1)return;
  const list=node.matches(GLASS)?[node]:[];list.push(...node.querySelectorAll(GLASS));
  // Стекло в стекле: карточка внутри карточки остается простой, иначе линза видит пустоту.
  for(const el of list)if(!el.dataset.glass&&!el.closest('[data-no-glass],.resIntro'))near.observe(el);
}
function start(){
  if(started)return;started=true;
  // Линзы стоят только у того, что рядом с экраном: длинные списки не нагружают телефон.
  near=new IntersectionObserver(items=>{for(const {target:el,isIntersecting:on} of items){
    if(!el.isConnected){near.unobserve(el);continue;}
    if(on&&el.offsetWidth>20){if(root.classList.contains('glass-copy')&&el.matches('main>nav,.app-header nav'))el.dataset.glassSource='#main';el.dataset.glass='panel';}else if(!on&&el.dataset.glass)delete el.dataset.glass;
  }},{rootMargin:NEAR});
  new MutationObserver(list=>{for(const m of list)for(const n of m.addedNodes)if(n.nodeName!=='LG-LAYER')find(n);}).observe(document.body,{childList:true,subtree:true});
  find(document.body);root.classList.add('glass');root.classList.toggle('glass-copy',window.LiquidGlass?.config?.engine==='copy');
}
export function liquidGlass(){
  if(started||matchMedia('(prefers-reduced-transparency:reduce)').matches)return;
  const s=document.createElement('script');s.src='/sol-stand/live/vendor/liquid-glass.min.js';s.onload=()=>{try{start();}catch{root.classList.remove('glass');}};document.head.append(s);
}
