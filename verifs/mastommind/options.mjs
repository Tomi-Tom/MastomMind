import {lancer,tel,T,mesurer,juge} from '../outils.mjs';
const D='mastommind/local/opt-';const b=await lancer();const log=[];
for(const k of (process.argv[2]||'abcde').split('')){const A=await tel(b,T[k]);
 await A.addInitScript(()=>localStorage.setItem('mastommind.local.reglages',JSON.stringify({noms:['Maximilien-Jean','Tom'],options:{mode:'simultane',colonnes:6,couleurs:8,essais:15,manches:7,doublons:true}})));
 await A.goto('http://localhost:5305/#/local');await A.waitForTimeout(2500);await A.tape('.pk-guichet .pk-composteur');
 for(let i=0;i<2;i++){await A.waitForSelector('.pk-passage');await A.waitForTimeout(900);await A.tape('.pk-passage .pk-composteur');await A.waitForSelector('.pk-atelier');for(const c of [0,1,2,3,4,7])await A.tape(`[data-couleur="${c}"]`);if(!i){await A.waitForTimeout(300);await A.screenshot({path:D+k+'1.png'});juge(log,k+' compose',await mesurer(A))}await A.tape('.pk-dock .pk-composteur')}
 await A.waitForSelector('.pk-plateau');await A.waitForTimeout(2500);
 for(let i=0;i<5;i++){for(const c of [6,1,5,3,2,7])await A.tape(`[data-couleur="${c}"]`);await A.tape('.pk-dock .pk-composteur');await A.waitForTimeout(2800)}
 for(const c of [6,1,5])await A.tape(`[data-couleur="${c}"]`);await A.waitForTimeout(2000);await A.screenshot({path:D+k+'2.png'});juge(log,k+' jeu',await mesurer(A));
 log.push('  cadre '+await A.evaluate(()=>{const c=document.querySelector('.pk-cadre');return c.scrollHeight+'/'+c.clientHeight+' top '+c.scrollTop}));
 if(A.err.length)log.push('console '+A.err.join('|').slice(0,200));await A.context().close()}
await b.close();console.log(log.join('\n'));
