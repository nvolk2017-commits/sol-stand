// ТЗ 01.12.2026: QR codes for client payment links, drawn in the app (no third-party library).
// ISO/IEC 18004 byte mode, error correction level M, versions 1–15 (links up to ~410 bytes).
const ECC_PER_BLOCK=[-1,10,16,26,18,24,16,18,22,22,26,30,22,22,24,24];
const BLOCKS=[-1,1,1,1,2,2,4,4,4,5,5,5,8,9,9,10];
const rawModules=v=>{let r=(16*v+128)*v+64;if(v>=2){const n=Math.floor(v/7)+2;r-=(25*n-10)*n-55;if(v>=7)r-=36;}return r;};
const dataCodewords=v=>Math.floor(rawModules(v)/8)-ECC_PER_BLOCK[v]*BLOCKS[v];
const mul=(x,y)=>{let z=0;for(let i=7;i>=0;i--){z=(z<<1)^((z>>>7)*0x11D);z^=((y>>>i)&1)*x;}return z&255;};
function rsDivisor(degree){const r=new Array(degree).fill(0);r[degree-1]=1;let root=1;
  for(let i=0;i<degree;i++){for(let j=0;j<r.length;j++){r[j]=mul(r[j],root);if(j+1<r.length)r[j]^=r[j+1];}root=mul(root,2);}return r;}
function rsRemainder(data,div){const r=div.map(()=>0);for(const b of data){const f=b^r.shift();r.push(0);div.forEach((c,i)=>{r[i]^=mul(c,f);});}return r;}
const bit=(x,i)=>((x>>>i)&1)!==0;

export function qrMatrix(text){
  const bytes=[...new TextEncoder().encode(text)];
  let ver=1;for(;ver<=15;ver++){const cap=dataCodewords(ver)*8;if(4+(ver<=9?8:16)+bytes.length*8<=cap)break;}
  if(ver>15)throw new Error('Ссылка слишком длинная для QR-кода.');
  const bits=[];const push=(v,n)=>{for(let i=n-1;i>=0;i--)bits.push((v>>>i)&1);};
  push(4,4);push(bytes.length,ver<=9?8:16);bytes.forEach(b=>push(b,8));
  const cap=dataCodewords(ver)*8;push(0,Math.min(4,cap-bits.length));push(0,(8-bits.length%8)%8);
  for(let pad=0xEC;bits.length<cap;pad^=0xEC^0x11)push(pad,8);
  const data=[];for(let i=0;i<bits.length;i+=8)data.push(parseInt(bits.slice(i,i+8).join(''),2));
  // Error correction blocks, interleaved.
  const nb=BLOCKS[ver],eccLen=ECC_PER_BLOCK[ver],raw=Math.floor(rawModules(ver)/8),nShort=nb-raw%nb,shortLen=Math.floor(raw/nb),div=rsDivisor(eccLen);
  const blocks=[];for(let i=0,k=0;i<nb;i++){const dat=data.slice(k,k+shortLen-eccLen+(i<nShort?0:1));k+=dat.length;const ecc=rsRemainder(dat,div);if(i<nShort)dat.push(0);blocks.push(dat.concat(ecc));}
  const words=[];for(let i=0;i<blocks[0].length;i++)blocks.forEach((b,j)=>{if(i!==shortLen-eccLen||j>=nShort)words.push(b[i]);});
  // Function patterns.
  const size=ver*4+17,m=Array.from({length:size},()=>new Array(size).fill(false)),fn=Array.from({length:size},()=>new Array(size).fill(false));
  const set=(x,y,d)=>{m[y][x]=d;fn[y][x]=true;};
  for(let i=0;i<size;i++){set(6,i,i%2===0);set(i,6,i%2===0);}
  for(const [cx,cy] of [[3,3],[size-4,3],[3,size-4]])for(let dy=-4;dy<=4;dy++)for(let dx=-4;dx<=4;dx++){const x=cx+dx,y=cy+dy;if(x>=0&&x<size&&y>=0&&y<size){const d=Math.max(Math.abs(dx),Math.abs(dy));set(x,y,d!==2&&d!==4);}}
  const align=[];if(ver>1){const n=Math.floor(ver/7)+2,step=Math.ceil((ver*4+4)/(n*2-2))*2;align.push(6);for(let i=0,pos=size-7;i<n-1;i++,pos-=step)align.splice(1,0,pos);}
  align.forEach((ax,i)=>align.forEach((ay,j)=>{if((i===0&&j===0)||(i===0&&j===align.length-1)||(i===align.length-1&&j===0))return;for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++)set(ax+dx,ay+dy,Math.max(Math.abs(dx),Math.abs(dy))!==1);}));
  const drawFormat=mask=>{const d=(0<<3)|mask;let r=d;for(let i=0;i<10;i++)r=(r<<1)^((r>>>9)*0x537);const b=((d<<10)|r)^0x5412;
    for(let i=0;i<=5;i++)set(8,i,bit(b,i));set(8,7,bit(b,6));set(8,8,bit(b,7));set(7,8,bit(b,8));for(let i=9;i<15;i++)set(14-i,8,bit(b,i));
    for(let i=0;i<8;i++)set(size-1-i,8,bit(b,i));for(let i=8;i<15;i++)set(8,size-15+i,bit(b,i));set(8,size-8,true);};
  drawFormat(0);
  if(ver>=7){let r=ver;for(let i=0;i<12;i++)r=(r<<1)^((r>>>11)*0x1F25);const b=(ver<<12)|r;for(let i=0;i<18;i++){const a=size-11+i%3,c=Math.floor(i/3);set(a,c,bit(b,i));set(c,a,bit(b,i));}}
  // Data, in the zigzag.
  let i=0;for(let right=size-1;right>=1;right-=2){if(right===6)right=5;for(let v=0;v<size;v++)for(let j=0;j<2;j++){const x=right-j,up=((right+1)&2)===0,y=up?size-1-v:v;
    if(!fn[y][x]&&i<words.length*8){m[y][x]=bit(words[i>>>3],7-(i&7));i++;}}}
  // Mask with the lowest penalty.
  const MASKS=[(x,y)=>(x+y)%2===0,(x,y)=>y%2===0,x=>x%3===0,(x,y)=>(x+y)%3===0,(x,y)=>(Math.floor(x/3)+Math.floor(y/2))%2===0,(x,y)=>x*y%2+x*y%3===0,(x,y)=>(x*y%2+x*y%3)%2===0,(x,y)=>((x+y)%2+x*y%3)%2===0];
  const apply=k=>{for(let y=0;y<size;y++)for(let x=0;x<size;x++)if(!fn[y][x]&&MASKS[k](x,y))m[y][x]=!m[y][x];};
  const penalty=()=>{let p=0,dark=0;const run=line=>{let c=1;for(let k=1;k<=line.length;k++){if(k<line.length&&line[k]===line[k-1])c++;else{if(c>=5)p+=3+(c-5);c=1;}}};
    for(let y=0;y<size;y++){run(m[y]);run(m.map(r=>r[y]));}
    for(let y=0;y<size-1;y++)for(let x=0;x<size-1;x++){const c=m[y][x];if(c===m[y][x+1]&&c===m[y+1][x]&&c===m[y+1][x+1])p+=3;}
    m.forEach(r=>r.forEach(c=>{if(c)dark++;}));p+=Math.floor(Math.abs(dark*20-size*size*10)/(size*size))*10;return p;};
  let best=0,bestP=Infinity;for(let k=0;k<8;k++){apply(k);drawFormat(k);const p=penalty();if(p<bestP){bestP=p;best=k;}apply(k);}
  apply(best);drawFormat(best);
  return m;
}
// An SVG with a 4-module quiet zone; `px` is the side in CSS pixels.
export function qrSvg(text,{px=240,color='#2f2a26',background='#fff'}={}){
  const m=qrMatrix(text),n=m.length+8;let d='';
  m.forEach((row,y)=>row.forEach((c,x)=>{if(c)d+=`M${x+4} ${y+4}h1v1h-1z`;}));
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n} ${n}" width="${px}" height="${px}" shape-rendering="crispEdges" role="img" aria-label="QR-код ссылки на оплату"><rect width="${n}" height="${n}" fill="${background}"/><path d="${d}" fill="${color}"/></svg>`;
}
// A PNG (data URL) for «Сохранить QR».
export async function qrPng(text,scale=12){
  const m=qrMatrix(text),n=m.length+8,c=document.createElement('canvas');c.width=c.height=n*scale;const g=c.getContext('2d');
  g.fillStyle='#fff';g.fillRect(0,0,c.width,c.height);g.fillStyle='#2f2a26';
  m.forEach((row,y)=>row.forEach((v,x)=>{if(v)g.fillRect((x+4)*scale,(y+4)*scale,scale,scale);}));return c.toDataURL('image/png');
}
