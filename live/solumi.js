// Солуми: подмигивает на главной и едва заметно дышит в «Моих лучах».
// При «Уменьшении движения» и если браузер не справился — остается обычная картинка.
const still=()=>matchMedia('(prefers-reduced-motion:reduce)').matches;
const picture=src=>new Promise((ok,no)=>{const i=new Image();i.onload=()=>ok(i);i.onerror=no;i.src=src;});

// Кадры века лежат одной полосой: от почти открытого глаза до закрытого. Показываем только измененный кусок поверх картинки.
const COUNT=10,WINK=[1,3,6,8,9,9,9,9,8,7,6,5,4,2,1,0],STEP=34,FIRST=1000,PAUSE=12000;
export async function wink(sun){
  if(!sun||still())return;
  try{await picture('/sol-stand/assets/maket/solumi-wink.webp');}catch{return;}
  if(!sun.isConnected)return;
  const lid=document.createElement('i');lid.setAttribute('aria-hidden','true');lid.hidden=true;sun.append(lid);
  const play=()=>{
    if(!sun.isConnected)return;
    if(document.hidden||still())return void setTimeout(play,PAUSE);
    let from=0;
    const tick=now=>{from||=now;const n=Math.floor((now-from)/STEP);if(!sun.isConnected)return;
      if(n>=WINK.length){lid.hidden=true;setTimeout(play,PAUSE);return;}
      lid.style.backgroundPosition=`${WINK[n]/(COUNT-1)*100}% 0`;lid.hidden=false;requestAnimationFrame(tick);};
    requestAnimationFrame(tick);
  };
  setTimeout(play,FIRST);
}

// Дыхание: видеокарта чуть сдвигает точки той же картинки. Кисти, перекладина и карточка с балансом неподвижны.
const SIZE=[1672,941],BREATH=4800,FRAME=32;
const VERTEX='attribute vec2 a;varying vec2 v;void main(){v=vec2(a.x,1.-a.y);gl_Position=vec4(a*2.-1.,0.,1.);}';
const FRAGMENT=`precision highp float;varying vec2 v;uniform sampler2D t;uniform float f;
float s(float a,float b,float x){x=clamp((x-a)/(b-a),0.,1.);return x*x*(3.-2.*x);}
void main(){vec2 z=vec2(1672.,941.),q=v*z;float p=(1.-cos(f))/2.,g=(1.-cos(f-.7))/2.-(1.-cos(.7))/2.;
float e=s(760.,800.,q.x)*(1.-s(1475.,1520.,q.x)),h=(1.-s(350.,436.,q.y))*s(20.,45.,q.y)*e,r=s(150.,330.,distance(q,vec2(1135.,280.)));
float b=s(470.,540.,q.y)*(1.-s(690.,760.,q.y))*e;
vec2 d=vec2(h*(q.x-1135.)*.009*g+b*(q.x-1145.)*.02*p,-9.*h*mix(p,g,r)+b*(q.y-520.)*.012*p);
gl_FragColor=vec4(texture2D(t,(q-d)/z).rgb,1.);}`;
export async function breathe(peek){
  if(!peek||still())return;
  let image;try{image=await picture('/sol-stand/assets/maket/solumi-glass.webp');}catch{return;}
  if(!peek.isConnected)return;
  const canvas=document.createElement('canvas');canvas.setAttribute('aria-hidden','true');
  const width=Math.min(SIZE[0],Math.round(peek.clientWidth*1.045*Math.min(3,devicePixelRatio||1)));
  canvas.width=width;canvas.height=Math.round(width*SIZE[1]/SIZE[0]);
  const gl=canvas.getContext('webgl',{alpha:false,antialias:false,powerPreference:'low-power'});if(!gl)return;
  const program=gl.createProgram();
  for(const [type,text] of [[gl.VERTEX_SHADER,VERTEX],[gl.FRAGMENT_SHADER,FRAGMENT]]){const x=gl.createShader(type);gl.shaderSource(x,text);gl.compileShader(x);gl.attachShader(program,x);}
  gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))return;
  gl.useProgram(program);gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([0,0,1,0,0,1,1,1]),gl.STATIC_DRAW);
  const place=gl.getAttribLocation(program,'a');gl.enableVertexAttribArray(place);gl.vertexAttribPointer(place,2,gl.FLOAT,false,0,0);
  gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());gl.texImage2D(gl.TEXTURE_2D,0,gl.RGB,gl.RGB,gl.UNSIGNED_BYTE,image);
  for(const [k,x] of [[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE],[gl.TEXTURE_MIN_FILTER,gl.LINEAR],[gl.TEXTURE_MAG_FILTER,gl.LINEAR]])gl.texParameteri(gl.TEXTURE_2D,k,x);
  const phase=gl.getUniformLocation(program,'f');gl.viewport(0,0,canvas.width,canvas.height);
  const draw=f=>{gl.uniform1f(phase,f);gl.drawArrays(gl.TRIANGLE_STRIP,0,4);};
  let seen=true,time=0,last=0,gone=false;
  const watch=new IntersectionObserver(x=>{seen=x.at(-1).isIntersecting;});
  const stop=()=>{gone=true;watch.disconnect();peek.classList.remove('breathing');canvas.remove();};
  canvas.addEventListener('webglcontextlost',stop);
  draw(0);peek.prepend(canvas);peek.classList.add('breathing');watch.observe(peek);
  const tick=now=>{
    if(gone)return;
    if(!peek.isConnected){stop();gl.getExtension('WEBGL_lose_context')?.loseContext();return;}
    const passed=now-last;
    if(passed>=FRAME-4){last=now;if(seen){time+=Math.min(passed,100);draw(time/BREATH*2*Math.PI);}}
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}
