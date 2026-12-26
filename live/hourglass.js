// Песочные часы «Резидентства» (ТЗ 26.12.2026). Песок показывает время до ранней записи: доли считаются по объему колбы.
// Слои: стекло без песка (resident-glass.webp), зерно песка (resident-sand.webp), струйка рисуется точками.
// Координаты исходника 1672×941; «кадр» — готовая картинка 1162×672. Нижняя колба стоит за стеклом: ее контур преломляет bend().
export const FRAME={w:1162,h:672};
const lerp=(a,b,t)=>a+(b-a)*t,smooth=(a,b,x)=>{x=Math.min(1,Math.max(0,(x-a)/(b-a)));return x*x*(3-2*x);};
export const toSource=(x,y)=>[1.458*(x+40)-69,1.391*(y+18)-9.3],toFrame=(x,y)=>[(x+69)/1.458-40,(y+9.3)/1.391-18];

// ---- Преломление у верхней грани карточки: кромка гнет сильно, плоская часть сдвигает и чуть увеличивает ----
const TOP=317,RIM=44,SHIFT=15,ZOOM=1.05,CX=790,CY=452,LINE=[[560,610],[660,600],[810,572],[910,532],[1010,482],[1115,422]];
const lineY=x=>{for(let i=1;i<LINE.length;i++)if(x<=LINE[i][0]){const [a,b]=[LINE[i-1],LINE[i]];return lerp(a[1],b[1],(x-a[0])/(b[0]-a[0]));}return 422;};
export function bend(x,y,c=1){
  const w=y<TOP?0:smooth(572,650,x)*(1-smooth(960,1060,x))*(1-smooth(lineY(x)-62,lineY(x)-10,y));if(w<=0)return [x,y];
  const k=(1-Math.min(1,(y-TOP)/RIM))**2.2,d=1+(c-1)*.13;
  return [x+(CX+(x-SHIFT-CX)/(ZOOM+.16*k*d)-x)*w,Math.max(TOP+3,y+(CY+(y-CY)/ZOOM-y)*w)+52*k*d*w];
}

// ---- Форма колб, снята с исходной иллюстрации ----
const up=(l,ox,oy)=>l.map(([x,y])=>[ox+x/3,oy+y/3]);
const TILT=.146,skew=(x,y)=>y-TILT*(x-1180);
const topL=up([[400,255],[330,300],[285,370],[255,440],[240,520],[258,585],[300,690],[365,780],[440,860],[490,930],[515,1000],[522,1050]],1000,60),
  topR=up([[980,370],[1060,420],[1110,480],[1125,540],[1110,620],[1080,700],[1030,770],[930,840],[800,890],[690,935],[620,980],[565,1040]],1000,60),
  lowL=up([[800,150],[730,190],[610,275],[480,372],[380,455],[320,530],[293,610],[291,690],[298,750],[312,800],[345,842],[420,874]],900,400),
  lowR=up([[880,150],[905,195],[970,290],[1050,385],[1110,465],[1140,560],[1152,650],[1155,750],[1132,810],[1092,860],[1062,894]],900,400),
  floor=up([[291,700],[312,800],[345,842],[420,878],[560,905],[750,928],[900,937],[1000,928],[1062,894],[1092,860],[1132,810],[1156,740]],900,400),
  heap=up([[291,742],[450,665],[600,590],[690,545],[750,527],[800,540],[900,598],[1050,680],[1156,748]],900,400);
const along=(l,v,key,val)=>{const p=l.map(q=>[key(q),val(q)]).sort((a,b)=>a[0]-b[0]);if(v<=p[0][0])return p[0][1];for(let i=1;i<p.length;i++)if(v<=p[i][0])return lerp(p[i-1][1],p[i][1],(v-p[i-1][0])/(p[i][0]-p[i-1][0]));return p.at(-1)[1];};
const V=([x,y])=>skew(x,y),X=([x])=>x,Y=([,y])=>y;
const table=(from,to,f)=>{const t=[];for(let v=from;v<=to;v++)t.push(f(v));return v=>t[Math.min(t.length-1,Math.max(0,Math.round(v)-from))];};
export const TOPV=[Math.ceil(Math.max(V(topL[0]),V(topR[0]))),Math.floor(Math.min(V(topL.at(-1)),V(topR.at(-1))))];
const tl=table(TOPV[0]-20,TOPV[1]+8,v=>along(topL,v,V,X)),tr=table(TOPV[0]-20,TOPV[1]+8,v=>along(topR,v,V,X));
const ll=table(445,715,y=>along(lowL,y,Y,X)),lr=table(445,715,y=>along(lowR,y,Y,X)),fl=table(990,1292,x=>along(floor,x,X,Y)),hp=table(990,1292,x=>along(heap,x,X,Y));
const BACK=u=>13*Math.sin(Math.PI*Math.min(1,u*1.05))*(1-.35*u); // дальний край поверхности чуть приподнят
const NOWTOP=248,PEAK=heap[4]; // уровень и вершина горки на исходном рисунке
const cone=(peak,x)=>peak+Math.max(0,Math.hypot(x-PEAK[0],9)-9)*(x<PEAK[0]?.5:.53);
// Объем: каждый слой колбы — круг своей ширины.
const topVolume=table(TOPV[0],TOPV[1],v=>{let s=0;for(let q=v;q<=TOPV[1];q++)s+=Math.max(0,tr(q)-tl(q))**2*Math.PI/4;return s;});
const lowVolume=table(470,712,peak=>{let s=0;for(let y=peak;y<713;y++){const a=ll(y),b=lr(y),r=(b-a)/2,m=(a+b)/2;for(let x=Math.ceil(a);x<b;x+=2)if(y>=cone(peak,x)&&y<=fl(x))s+=4*Math.sqrt(Math.max(0,r*r-(x-m)**2));}return s;});
const solve=(f,a,b,need)=>{for(let i=0;i<30;i++){const m=(a+b)/2;if(f(m)>need)a=m;else b=m;}return (a+b)/2;};
export const FULL=Math.min(topVolume(TOPV[0]+26),lowVolume(492));
export const levels=top=>({surface:top>0?solve(topVolume,TOPV[0],TOPV[1],FULL*top):Infinity,peak:top<1?solve(lowVolume,470,712,FULL*(1-top)):Infinity});

/** Где взять песок для точки исходника: [x, y, непрозрачность] или null. */
export function sandAt(x,y,{surface,peak}){
  if(y<436){
    const v=skew(x,y);if(v<TOPV[0]-20||v>TOPV[1]+1||surface===Infinity)return null;
    const a=tl(v),b=tr(v),edge=Math.min(x-a,b-x);if(edge<-1)return null;
    const u=Math.min(1,Math.max(0,(x-a)/Math.max(1,b-a))),size=(tr(surface)-tl(surface))/(tr(NOWTOP)-tl(NOWTOP)),e=surface-BACK(u)*size,e0=NOWTOP-BACK(u);if(v<e-1)return null;
    const t=Math.min(1,Math.max(0,(v-e)/Math.max(1,TOPV[1]-e))),v0=e0+2+t*(TOPV[1]-e0-2),x0=lerp(tl(v0),tr(v0),.015+.97*u);
    return [x0,v0+TILT*(x0-1180),Math.min(1,(edge+1)/2.2)*Math.min(1,(v-e+1)/2)];
  }
  if(y<455||peak===Infinity||x<ll(y)||x>lr(y))return null;
  const wall=Math.min(x-ll(y),lr(y)-x),h=cone(peak,x)+16*Math.exp(-wall/9),f=fl(x);if(y<h-1||y>f+1)return null;
  const x0=Math.min(1278,Math.max(1004,x)),h0=hp(x0)+3,t=Math.min(1,Math.max(0,(y-h)/Math.max(12,f-h)));
  return [x0,h0+t*(fl(x0)-3-h0),Math.min(1,(y-h+1)/2)*Math.min(1,(f+1-y)/3)*Math.min(1,(wall+.5)/6)];
}
// Песок и струйка на исходном рисунке — что убрать со стекла.
export const wasSand=(x,y,pad=5)=>{
  if(y<438){const v=skew(x,y);if(v<NOWTOP-20)return false;if(v>TOPV[1]-3)return x>1166&&x<1192;const a=tl(v),b=tr(v),u=Math.min(1,Math.max(0,(x-a)/Math.max(1,b-a)));return x>a-pad&&x<b+pad&&v>NOWTOP-BACK(u)-pad;}
  const px=1176-(y-437)*.182;if(y<590&&Math.abs(x-px)<17-(y<470?5:0))return true;
  return x>996-pad&&x<1286+pad&&y>hp(x)-(pad>3?48:0)&&y<fl(x)+1;
};
export const SAND={x:1070,y:225,w:300,h:495}; // вырезка зерна из исходника: верх и низ одним листом
export const sheet=(x,y)=>[x-(y<436?1070:990),y-225];

// ---- Время ----
/** Режим часов по времени сервера; периоды приходят с сервера. */
export function hourglass(now,periods){
  const p=Number.isFinite(now)&&(periods||[]).map(q=>({month:q.month,start:Date.parse(q.start),open:Date.parse(q.open),general:Date.parse(q.general),reset:Date.parse(q.reset)})).find(q=>q.start<=now&&now<q.reset);
  if(!p||!(p.start<p.open&&p.open<p.general&&p.general<p.reset))return {state:'unknown'};
  const top=Math.max(0,(p.open-now)/(p.open-p.start));
  return {...p,state:now<p.open?'running':now<p.general?'presale':'general',top,bottom:1-top,flow:top>0,until:now<p.open?p.open:now<p.general?p.general:p.reset};
}

// ---- Рисунок ----
const load=src=>new Promise((ok,no)=>{const i=new Image();i.onload=()=>ok(i);i.onerror=no;i.src=src;});
let art=null;
const layers=()=>art||=Promise.all([load('/sol-stand/assets/maket/resident-glass.webp'),load('/sol-stand/assets/maket/resident-sand.webp')]).then(([glass,sand])=>{
  const px=(img,w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;const g=c.getContext('2d',{willReadFrequently:true});g.drawImage(img,0,0,w,h);return g.getImageData(0,0,w,h).data;};
  return {glass:px(glass,FRAME.w,FRAME.h),sand:px(sand,sand.naturalWidth,sand.naturalHeight),sw:sand.naturalWidth,sh:sand.naturalHeight};
}).catch(e=>{art=null;throw e;});
function paint(g,{glass,sand,sw,sh},top){
  const L=levels(top),x0=610,x1=990,y0=60,y1=520,img=g.createImageData(x1-x0,y1-y0),o=img.data;
  for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++){
    const i=(y*FRAME.w+x)*4,j=((y-y0)*(x1-x0)+x-x0)*4;o[j+3]=glass[i+3];
    const light=Math.max(0,(glass[i]*.3+glass[i+1]*.59+glass[i+2]*.11-226)/29); // отражения остаются поверх песка
    const [sx,sy]=toSource(...bend(x,y)),s=y>=TOP-16&&y<TOP||(y<TOP)!==(sy<436)?null:sandAt(sx,sy,L);
    for(let c=0;c<3;c++){
      let v=glass[i+c];
      if(s){const [qx,qy]=sheet(s[0],s[1]),ax=Math.min(sw-2,Math.max(0,qx)),ay=Math.min(sh-2,Math.max(0,qy)),ix=ax|0,iy=ay|0,u=ax-ix,w=ay-iy,at=(a,b)=>sand[((iy+b)*sw+ix+a)*4+c];
        const grain=lerp(lerp(at(0,0),at(1,0),u),lerp(at(0,1),at(1,1),u),w);v=lerp(v,grain,s[2]*(1-(y<TOP?.2:.5)*light));}
      o[j+c]=v;
    }
  }
  g.putImageData(img,x0,y0);return L;
}
// Струйка: зерна падают из горлышка до вершины горки; за стеклом путь преломляется так же, как контур колбы.
function stream(g,L,t){
  g.clearRect(0,0,FRAME.w,FRAME.h);
  const end=Math.min(L.peak===Infinity?700:L.peak+2,702),path=y=>y<437?1177:y<576?1176-(y-437)*.182:1150.7;
  const spot=(sy,off,r,a)=>{let [x,y]=toFrame(path(sy)+off,sy);
    if(sy>445){y=CY+(y-CY)*ZOOM;x=CX+(x-CX)*ZOOM+SHIFT*smooth(TOP-3,TOP+2,y);}
    if(y>TOP-17&&y<TOP)a*=.45;g.globalAlpha=a;g.beginPath();g.arc(x,y,r,0,7);g.fill();};
  g.lineWidth=2.6;g.lineCap='round';g.strokeStyle='#7d2f45';g.globalAlpha=.42;g.beginPath();for(let sy=400,go=false;sy<end;sy+=6){let [x,y]=toFrame(path(sy),sy);if(sy>445){y=CY+(y-CY)*ZOOM;x=CX+(x-CX)*ZOOM+SHIFT*smooth(TOP-3,TOP+2,y);}if(y>TOP-17&&y<TOP+1){go=false;continue;}go?g.lineTo(x,y):g.moveTo(x,y);go=true;}g.stroke();
  for(let i=0;i<230;i++){
    const seed=Math.sin(i*127.1)*43758.5453,n=seed-Math.floor(seed),m=(n*97.3)%1,p=(n+t*(.00034+.00012*m))%1,sy=lerp(400,end,p*p*.35+p*.65),wide=sy<437?3.4:2.2+2.6*p;
    g.fillStyle=m>.82?'#c98795':m>.45?'#8d3c50':'#6f2237';
    spot(sy,((n*53.7)%1-.5)*2*wide*(m>.9?2:1),.75+m*.75,sy<437?.9:.78);
  }
  g.globalAlpha=1;
}
/** Ставит часы в host. clock() — время сервера, periods — границы с сервера, onPhase — смена текста. */
export function mountHourglass(host,{clock,periods,onPhase}){
  const still=matchMedia('(prefers-reduced-motion:reduce)');let raf=0,timer=0,level=null,drawn=null,last=0,state=hourglass(clock(),periods),seen=true;
  host.innerHTML=`<canvas width="${FRAME.w}" height="${FRAME.h}"></canvas><canvas width="${FRAME.w}" height="${FRAME.h}"></canvas>`;
  const [body,flow]=host.children,g=body.getContext('2d'),f=flow.getContext('2d');
  const alive=()=>host.isConnected,run=()=>state.flow&&!still.matches&&!document.hidden&&seen&&drawn;
  const draw=async()=>{
    let a;try{a=await layers();}catch{host.classList.add('is-plain');return;}
    if(!alive())return;const top=state.state==='unknown'?.5:state.top;
    // Уровень меняется медленно: колба перерисовывается, только когда разница уже видна.
    if(drawn===null||Math.abs(top-drawn)>.001||(top===0)!==(drawn===0)){
      if(drawn!==null&&Math.abs(top-drawn)>.2&&!still.matches)host.animate([{opacity:.25},{opacity:1}],{duration:900,easing:'ease-out'});
      if(drawn===null){const i=new ImageData(new Uint8ClampedArray(a.glass),FRAME.w,FRAME.h);g.putImageData(i,0,0);}
      level=paint(g,a,top);drawn=top;host.dataset.top=top.toFixed(4);
    }
    host.dataset.state=state.state;cancelAnimationFrame(raf);if(run())raf=requestAnimationFrame(tick);else f.clearRect(0,0,FRAME.w,FRAME.h);
  };
  const tick=now=>{if(!alive())return stop();if(!run()){f.clearRect(0,0,FRAME.w,FRAME.h);return;}if(now-last>32){last=now;stream(f,level,now);}raf=requestAnimationFrame(tick);};
  const update=()=>{
    if(!alive())return stop();clearTimeout(timer);const before=state;state=hourglass(clock(),periods);
    if(before.state!==state.state||before.month!==state.month)onPhase?.(state);
    draw();if(state.until)timer=setTimeout(update,Math.min(60000,Math.max(20,state.until-clock()+5)));
  };
  const wake=()=>{if(!alive())return stop();if(document.hidden){cancelAnimationFrame(raf);clearTimeout(timer);}else update();};
  const eye=new IntersectionObserver(([e])=>{seen=e.isIntersecting;if(seen)draw();else cancelAnimationFrame(raf);});eye.observe(host);
  function stop(){cancelAnimationFrame(raf);clearTimeout(timer);eye.disconnect();document.removeEventListener('visibilitychange',wake);still.removeEventListener('change',update);}
  document.addEventListener('visibilitychange',wake);still.addEventListener('change',update);update();
  return {stop,update,state:()=>state};
}
