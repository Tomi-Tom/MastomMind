import {lancer,tel,T,mesurer,juge} from '../outils.mjs';
const D='mastommind/vues/';import fs from 'fs';fs.mkdirSync(D,{recursive:true});const U='http://localhost:5305/';
const b=await lancer();const log=[];const quels=(process.argv[2]||'abcde').split('');
for(const k of quels){const p=await tel(b,T[k]);const s=async(n,o)=>{await p.screenshot({path:`${D}${k}-${n}.png`});juge(log,k+' '+n,await mesurer(p),o)};
 try{await p.goto(U);await p.waitForTimeout(3000);await s('1hall');
 await p.tape(p.getByRole('button',{name:'Règle'}));await p.waitForTimeout(400);await s('1regle',{hors:false});await p.goBack();await p.waitForTimeout(300);
 log.push('   regle fermee '+(await p.locator('[role=dialog]').count()));
 await p.getByLabel('Votre pseudo').fill('Tom');await p.tape(p.getByRole('radio',{name:/robot/}));
 await p.tape('.pk-guichet .pk-composteur');await p.waitForSelector('.pk-salon');await p.waitForTimeout(1800);await s('2salon');
 await p.tape('.pk-carte');await p.waitForTimeout(400);await s('2reglages',{hors:false});await p.goBack();await p.waitForTimeout(300);
 await p.tape('.pk-guichet .pk-composteur');await p.waitForSelector('.pk-table');await p.waitForTimeout(3000);await s('3compose');
 for(const c of [0,1,2,3])await p.tape(`[data-couleur="${c}"]`);await p.waitForTimeout(250);await s('3plein');
 let [x,y]=await p.centre('.pk-billet');await p.glisse(x,y,0,-70);await p.waitForSelector('.pk-plateau',{timeout:30000});await p.waitForTimeout(1500);await s('4vide');
 for(const g of [[0,0,1,1],[2,2,3,3],[4,4,5,5]]){for(const c of g)await p.tape(`[data-couleur="${c}"]`);[x,y]=await p.centre('.pk-billet');await p.glisse(x,y,0,-70);await p.waitForTimeout(2800);}
 await p.tape(`[data-couleur="0"]`);await p.tape(`[data-couleur="4"]`);await p.waitForTimeout(300);await s('5jeu');
 await p.tape('.pk-etiquette >> nth=1');await p.waitForTimeout(500);await s('5lui');
 await p.tape('.pk-tete .carnet button');await p.waitForTimeout(400);await s('6menu',{hors:false});
 }catch(e){log.push('KO EXC '+k+' '+e.message.slice(0,300));await p.screenshot({path:`${D}${k}-err.png`})}
 if(p.err.length)log.push('KO console '+k+' '+p.err.join('|').slice(0,400));await p.context().close();}
await b.close();console.log(log.join('\n'));
