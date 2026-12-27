import { chromium } from 'playwright';
export const T={a:[390,844],b:[390,664],c:[360,640],d:[320,568],e:[844,390]};
export const lancer=()=>chromium.launch({channel:'chrome'});
export async function tel(b,[w,h],opt={}){const c=await b.newContext({viewport:{width:w,height:h},deviceScaleFactor:2,isMobile:true,hasTouch:true,...opt});const p=await c.newPage();p.err=[];
 p.on('pageerror',e=>p.err.push(e.message));p.on('console',m=>m.type()=='error'&&p.err.push(m.text()));p.cdp=await c.newCDPSession(p);
 p.touch=(type,pts)=>p.cdp.send('Input.dispatchTouchEvent',{type,touchPoints:pts});
 p.doigt=async(x,y)=>{await p.touch('touchStart',[{x,y}]);await p.waitForTimeout(25);await p.touch('touchEnd',[])};
 p.tape=async(l)=>{const q=typeof l=='string'?p.locator(l).first():l;await q.waitFor({state:'visible',timeout:15000});const r=await q.boundingBox();await p.doigt(r.x+r.width/2,r.y+r.height/2);await p.waitForTimeout(40)};
 p.glisse=async(x,y,dx,dy,ms=160,n=8,surplace)=>{await p.touch('touchStart',[{x,y}]);for(let i=1;i<=n;i++){await p.touch('touchMove',[{x:x+dx*i/n,y:y+dy*i/n}]);await p.waitForTimeout(ms/n)}if(surplace)await surplace();await p.touch('touchEnd',[]);await p.waitForTimeout(60)};
 p.centre=async(s)=>{const r=await (typeof s=='string'?p.locator(s).first():s).boundingBox();return [r.x+r.width/2,r.y+r.height/2]};
 return p}
// débordement, cibles < 44, cibles recouvertes ou hors écran, texte < 14 px
export const mesurer=(p)=>p.evaluate(()=>{const W=innerWidth,H=innerHeight;const nom=e=>(e.getAttribute('aria-label')||e.innerText||e.tagName).trim().replace(/\s+/g,' ').slice(0,30);
 const vis=e=>{for(let x=e;x;x=x.parentElement){const s=getComputedStyle(x);if(s.visibility=='hidden'||s.display=='none'||+s.opacity==0)return false}return !e.closest('.sr-only,.arcade-sr,[inert]')};
 const modale=[...document.querySelectorAll('[role=dialog]')].filter(vis).pop();
 const zone=e=>{const l=e.closest('label');return (l&&/INPUT/.test(e.tagName)&&/checkbox|radio/.test(e.type))?l:e};
 const c=[...document.querySelectorAll('button,a,input,select,textarea,summary,[role=button]')].filter(e=>vis(e)&&(!modale||modale.contains(e))).map(e=>[e,zone(e).getBoundingClientRect()]).filter(([,r])=>r.width&&r.height);
 const petites=c.filter(([e,r])=>!(e.dataset.lettre&&r.height>=43.5)).filter(([,r])=>r.width<43.5||r.height<43.5).map(([e,r])=>`${nom(e)} ${Math.round(r.width)}x${Math.round(r.height)}`);
 const hors=c.filter(([,r])=>r.right>W+1||r.left<-1||r.bottom>H+1||r.top<-1).map(([e,r])=>`${nom(e)} [${Math.round(r.left)},${Math.round(r.top)},${Math.round(r.right)},${Math.round(r.bottom)}]`);
 const couv=c.filter(([e,r])=>{const x=r.left+r.width/2,y=r.top+r.height/2;if(x<0||y<0||x>W||y>H)return false;const t=document.elementFromPoint(x,y);return t&&!e.contains(t)&&!t.contains(e)&&!zone(e).contains(t)}).map(([e,r])=>{const t=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);return nom(e)+' < '+t.className});
 const mini=new Set();const w=document.createTreeWalker(document.body,4);while(w.nextNode()){const t=w.currentNode;if(!t.data.trim()||!vis(t.parentElement)||t.parentElement.closest('[aria-hidden=true],script,style'))continue;const f=parseFloat(getComputedStyle(t.parentElement).fontSize);if(f<14)mini.add(`${t.data.trim().slice(0,20)} ${f}`)}
 return {debord:document.documentElement.scrollWidth-W,defile:document.documentElement.scrollHeight-H,petites,hors,couv,mini:[...mini]}});
export function juge(log,n,m,{hors=true}={}){const f=[];if(m.debord>0)f.push('debord '+m.debord);if(m.petites.length)f.push('petites: '+m.petites.join(' | '));if(hors&&m.hors.length)f.push('hors: '+m.hors.join(' | '));if(m.couv.length)f.push('couvert: '+m.couv.join(' | '));if(m.mini.length)f.push('mini: '+m.mini.join(' | '));log.push((f.length?'KO ':'ok ')+n+' '+f.join('\n      '))}
