// Taille reellement affichee et contraste reellement peint de chaque texte visible.
import sharp from 'sharp';
export async function lisible(p){
 const l=await p.evaluate(()=>{const out=[];const cv=document.createElement('canvas').getContext('2d',{willReadFrequently:true});const RGB=c=>{cv.clearRect(0,0,1,1);cv.fillStyle=c;cv.fillRect(0,0,1,1);const d=cv.getImageData(0,0,1,1).data;return `rgba(${d[0]}, ${d[1]}, ${d[2]}, ${d[3]/255})`};
  const vis=e=>{for(let x=e;x;x=x.parentElement){const s=getComputedStyle(x);if(s.visibility=='hidden'||s.display=='none'||+s.opacity<0.05)return false;if(s.clipPath=='inset(50%)')return false}return !e.closest('.sr-only,.arcade-sr,[inert]')};
  const modale=[...document.querySelectorAll('[role=dialog]')].filter(vis).pop();
  const ech=e=>{let k=1;for(let x=e;x;x=x.parentElement){const t=getComputedStyle(x).transform;if(t&&t!='none'){const m=new DOMMatrix(t);k*=Math.hypot(m.c,m.d)}}return k};
  const op=e=>{let k=1;for(let x=e;x;x=x.parentElement)k*=+getComputedStyle(x).opacity;return k};
  const w=document.createTreeWalker(document.body,4);
  while(w.nextNode()){const t=w.currentNode,e=t.parentElement;if(!t.data.trim()||e.closest('script,style')||!vis(e)||(modale&&!modale.contains(e)))continue;
   if(e.closest('.vl')&&!e.closest('.vl-h'))continue;
   const r=document.createRange();r.selectNodeContents(t);const b=r.getBoundingClientRect();if(b.width<2||b.height<2||b.right<1||b.bottom<1||b.left>innerWidth-1||b.top>innerHeight-1)continue;
   const s=getComputedStyle(e);const cx=b.left+b.width/2,cy=b.top+b.height/2;const h=document.elementFromPoint(cx,cy);
   out.push({t:t.data.trim().replace(/\s+/g,' ').slice(0,34),c:((e.className.baseVal??e.className)||e.tagName)+'<'+(e.parentElement.className.baseVal??e.parentElement.className),px:+(parseFloat(s.fontSize)*ech(e)).toFixed(1),col:RGB(e.namespaceURI.includes('svg')?s.fill:s.color),op:op(e),b:[b.left,b.top,b.width,b.height],inactif:!!e.closest(':disabled'),jeu:!e.closest('[role=dialog]')&&!!e.closest('[data-jeu],.plateau,.pk-plateau,.pk-dock,.pk-tete,.consigne,.chevalet,.poincon,.reserve,.tag,.gestes,.table-souple')})}
  for(const e of document.querySelectorAll('input:not([type=radio]):not([type=checkbox])')){if(!vis(e))continue;const b=e.getBoundingClientRect(),s=getComputedStyle(e,e.value?null:'::placeholder');if(+s.opacity==0)continue;out.push({t:'champ '+(e.value||e.placeholder),c:e.className,px:+(parseFloat(s.fontSize)*ech(e)).toFixed(1),col:RGB(s.color),op:op(e)*(e.value?1:+s.opacity),b:[b.left,b.top,b.width,b.height]})}
  return out});
 const st=await p.addStyleTag({content:'*,*::before,*::after,*::placeholder{color:transparent!important;-webkit-text-fill-color:transparent!important;text-shadow:none!important;animation-play-state:paused!important;transition:none!important}svg text{fill:transparent!important}'});
 const img=await p.screenshot();await st.evaluate(e=>e.remove());
 const {data,info}=await sharp(img).removeAlpha().raw().toBuffer({resolveWithObject:true});const k=info.width/p.viewportSize().width;
 const lum=c=>{const f=c.map(v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4});return .2126*f[0]+.7152*f[1]+.0722*f[2]};
 const lire=c=>{let m=c.match(/^rgba?\(([^)]+)\)/);if(m){const n=m[1].split(/[ ,/]+/).map(Number);return [n.slice(0,3),n[3]??1]}m=c.match(/^color\(srgb ([^)]+)\)/);const n=m[1].split(/[ /]+/).map(Number);return [n.slice(0,3).map(v=>v*255),n[3]??1]};
 for(const o of l){const [c,a]=lire(o.col);const al=a*o.op;const v=[];const [x,y,w,h]=o.b;for(let i=1;i<12;i++)for(let j=1;j<6;j++){const X=Math.round((x+w*i/12)*k),Y=Math.round((y+h*j/6)*k);if(X<0||Y<0||X>=info.width||Y>=info.height)continue;const q=(Y*info.width+X)*3;const f=[data[q],data[q+1],data[q+2]];const L=lum(f),M=lum(c.map((n,z)=>n*al+f[z]*(1-al)));v.push((Math.max(L,M)+.05)/(Math.min(L,M)+.05))}
  v.sort((a,b)=>a-b);o.k=v.length?+v[Math.floor(v.length*.2)].toFixed(1):0}
 return l}
export function jugeLisible(log,n,l,{mini=14,jeu=16}={}){const pt=[],ct=[];for(const o of l){const m=o.jeu?jeu:mini;const d=`${o.t} {${String(o.c).slice(0,50)}}`;if(o.px<m-.05)pt.push(`${o.px} ${o.jeu?'J ':''}${d}`);if(o.k<(o.jeu?7:4.5)-.05)ct.push(`${o.k} ${o.jeu?'J ':''}${o.inactif?'inactif ':''}${d}`)}
 log.push(`${pt.length||ct.length?'KO':'ok'} ${n} : ${l.length} textes, mini ${Math.min(...l.map(o=>o.px))} px${pt.length?'\n   PETIT '+[...new Set(pt)].join('\n         '):''}${ct.length?'\n   PALE  '+[...new Set(ct)].join('\n         '):''}`)}
