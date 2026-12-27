// Tous les ecrans, toutes les tailles : node lecture.mjs <dossier> [pc,pc2,tabc,tab,a..e] [vues]
import {lancer,tel,T,mesurer,juge} from '../outils.mjs';import {lisible,jugeLisible} from '../lisible.mjs';import fs from 'fs';
const [dossier='lecture',liste='pc,b',...o]=process.argv.slice(2);const D=`mastommind/${dossier}/`;fs.mkdirSync(D,{recursive:true});const U='http://localhost:5305/';
const V={pc:[1440,900],pcp:[1280,720],pcg:[1920,1080],pcm:[1160,655],tabc:[1180,820],tab:[820,1180],petitpc:[1000,700],pct:[1200,1000],pcl:[1920,860]};
const b=await lancer();const log=[];
const verdict=(s,g)=>{let e=0,n=0;for(let i=0;i<4;i++)if(s[i]===g[i])e++;for(let c=0;c<6;c++)n+=Math.min(s.filter(x=>x==c).length,g.filter(x=>x==c).length);return [e,n-e]};
const tous=[];for(let i=0;i<1296;i++)tous.push([i%6,(i/6|0)%6,(i/36|0)%6,(i/216|0)%6]);
for(const k of liste.split(',')){const poche=!!T[k]||k=='tab'||k=='petitpc';const p=T[k]?await tel(b,T[k]):await (async()=>{const c=await b.newContext({viewport:{width:V[k][0],height:V[k][1]},hasTouch:k.startsWith('tab')});const p=await c.newPage();p.err=[];p.on('pageerror',e=>p.err.push(e.message));p.on('console',m=>m.type()=='error'&&p.err.push(m.text()));p.tape=async s=>(typeof s=='string'?p.locator(s).first():s).click();return p})();
 const s=async(n,opt)=>{await p.screenshot({path:`${D}${k}-${n}.png`});jugeLisible(log,k+' '+n,await lisible(p),poche?{jeu:14}:{});if(poche)juge(log,k+' '+n,await mesurer(p),opt)};
 const pose=async g=>{for(const c of g){if(poche)await p.tape(`[data-couleur="${c}"]`);else await p.keyboard.press(String(c+1));await p.waitForTimeout(40)}};
 const envoi=async()=>{if(poche)await p.tape('.pk-dock .pk-composteur');else await p.keyboard.press('Enter')};
 try{await p.goto(U);await p.waitForTimeout(3600);await s('1accueil');if(!poche)await p.evaluate(()=>document.querySelector('.hall-defile')?.scrollTo(0,9999));
  await p.getByLabel('Votre pseudo').fill('Tom');
  if(poche){await p.tape(p.getByRole('radio',{name:/robot/}));await p.waitForTimeout(200);await s('1choisi');await p.tape('.pk-guichet .pk-composteur');await p.waitForSelector('.pk-salon')}
  else{await p.getByRole('button',{name:/Jouer contre le robot/}).click({force:true})}
  await p.waitForTimeout(2600);await s('2salon');
  if(poche)await p.tape('.pk-guichet .pk-composteur');else await p.getByRole('button',{name:/Lancer le match/}).first().click();
  await p.waitForTimeout(2600);await s('3compose');await pose([0,1,2,3]);await p.waitForTimeout(300);await s('3plein');await envoi();
  await p.waitForFunction(()=>!document.querySelector('.pk-atelier')&&!/compose (son|le sien)|Scellez|scellez/i.test(document.querySelector('.consigne,.pk-fente,[data-consigne]')?.innerText??''),{timeout:40000}).catch(()=>{});await p.waitForSelector('.rang--courant,.pk-plateau,.mm-barre',{timeout:30000}).catch(()=>{});await p.waitForTimeout(1800);await s('4vide');
  let reste=tous;for(let i=0;i<10;i++){const fini=await p.locator('.grand,.pk-arrivee,[role=dialog]').count();if(fini)break;
   const g=i<3?[[0,0,1,1],[2,2,3,3],[4,4,5,5]][i]:reste[Math.floor(reste.length/2)]??[0,1,2,3];
   if(i==3){await pose(g.slice(0,2));await p.waitForTimeout(300);await s('5jeu');await pose(g.slice(2))}else await pose(g);
   await p.waitForTimeout(120);await envoi();await p.waitForTimeout(3300);
   const m=await p.evaluate(n=>{const l=[...document.querySelectorAll('[aria-label*="Votre plateau"] .rang--joue .marques,[aria-label*="Plateau de Tom"] .pk-rang:not(.pk-rang--futur) .marques,[data-rang-joue] [data-verdict]')];return l[n]?.getAttribute('aria-label')??null},i);
   if(m){const n=(m.match(/\d+/g)??[]).map(Number);const e=/aucun|rien/i.test(m)&&!n.length?[0,0]:null;const ex=+(m.match(/(\d+)[^\d]*(bien|bonne place|exact)/i)?.[1]??0),co=+(m.match(/(\d+)[^\d]*(mal|mauvaise)/i)?.[1]??0);reste=reste.filter(x=>{const v=verdict(x,g);return v[0]==ex&&v[1]==co});if(i==0)log.push('  verdict lu : '+m+' reste '+reste.length)}
   if(m&&/\b4\b[^\d]*(bien|bonne place|exact)/i.test(m)||reste.length==1&&String(reste[0])==String(g))await p.waitForSelector('.grand,.pk-arrivee',{timeout:15000}).catch(()=>{})}
  await p.waitForTimeout(3200);await s('6fin');
  const c=await p.getByRole('button',{name:/Revoir la table/}).count();if(c){if(poche)await p.tape(p.getByRole('button',{name:/Revoir la table/}));else await p.getByRole('button',{name:/Revoir la table/}).click();await p.waitForTimeout(700);await s('7revoir')}
  const me=p.getByRole('button',{name:'Menu'}).first();if(poche)await p.tape(me);else await me.click();await p.waitForTimeout(400);await s('8menu',{hors:false});
 }catch(e){log.push('KO EXC '+k+' '+e.message.slice(0,300));await p.screenshot({path:`${D}${k}-err.png`})}
 if(p.err.length)log.push('KO console '+k+' '+p.err.join('|').slice(0,400));await p.context().close()}
await b.close();fs.writeFileSync(D+'journal.txt',log.join('\n'));console.log(log.join('\n').slice(0,+(process.env.MAX??14000)));
