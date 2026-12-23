// 13.10.2026: the web font loads without holding the first paint.
{const f=document.getElementById('font-css');if(f){if(f.sheet)f.media='all';else f.addEventListener('load',()=>{f.media='all';},{once:true});}}
// ТЗ 03.11.2026: several directions at once, search by name, reset; the choice
// survives a visit to a trainer's card and back. The page works without this too.
const tools=document.querySelector('.cat-tools');
if(tools){
  tools.hidden=false;
  const STORE='sol-catalog-filter',cards=[...document.querySelectorAll('.cat-card')],none=document.getElementById('cat-none'),q=document.getElementById('cat-q'),reset=document.getElementById('cat-reset'),buttons=[...tools.querySelectorAll('[data-filter]')];
  let picked=new Set();
  try{const saved=JSON.parse(sessionStorage.getItem(STORE)||'null');if(saved){q.value=saved.q||'';picked=new Set(saved.picked||[]);}}catch{}
  const apply=()=>{const text=q.value.trim().toLowerCase();let shown=0;
    for(const b of buttons)b.setAttribute('aria-pressed',String(b.dataset.filter?picked.has(b.dataset.filter):!picked.size));
    for(const c of cards){const own=c.dataset.directions.split('|'),ok=(!picked.size||own.some(d=>picked.has(d)))&&(!text||c.dataset.name.includes(text));c.hidden=!ok;if(ok)shown++;}
    if(none)none.hidden=shown>0;reset.hidden=!picked.size&&!text;
    try{sessionStorage.setItem(STORE,JSON.stringify({q:q.value,picked:[...picked]}));}catch{}};
  tools.addEventListener('click',e=>{const b=e.target.closest('[data-filter]');if(!b)return;if(!b.dataset.filter)picked.clear();else if(picked.has(b.dataset.filter))picked.delete(b.dataset.filter);else picked.add(b.dataset.filter);apply();});
  q.addEventListener('input',apply);reset.addEventListener('click',()=>{picked.clear();q.value='';apply();});
  apply();
}
