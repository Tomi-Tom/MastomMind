import {lancer,tel,T,mesurer,juge} from '../outils.mjs';
const D='mastommind/ligne/';const U='http://localhost:5305/';const b=await lancer();const log=[];
const A=await tel(b,T.a),B=await tel(b,T.d);
const s=async(p,n,o)=>{await p.screenshot({path:`${D}${n}.png`});juge(log,n,await mesurer(p),o)};
const pose=async(p,g)=>{for(const c of g)await p.tape(`[data-couleur="${c}"]`)};
const pousse=async(p,dy=-70)=>{const [x,y]=await p.centre('.pk-billet');await p.glisse(x,y,0,dy)};
const billet=p=>p.evaluate(()=>[...document.querySelectorAll('.pk-billet [data-place]')].map(e=>e.getAttribute('aria-label')).join(' / '));
const rangs=p=>p.locator('.pk-rang:not(.pk-rang--futur)').count();
try{
 await A.goto(U);await A.waitForTimeout(2500);await A.getByLabel('Votre pseudo').fill('Tom');
 let [x,y]=await A.centre('.pk-billet-trajet');await A.glisse(x,y,0,-80);await A.waitForSelector('.pk-salon');await A.waitForTimeout(1500);
 const url=A.url();log.push('url '+url);await s(A,'01-salon-vide');
 await B.goto(url);await B.waitForTimeout(2500);await s(B,'02-invitation');
 await B.getByLabel('Votre pseudo').fill('Léa');await B.tape('.pk-guichet .pk-composteur');await B.waitForSelector('.pk-salon');await B.waitForTimeout(800);await s(B,'03-salon-invite');
 await A.waitForTimeout(500);await A.tape('.pk-guichet .pk-composteur');
 for(const p of [A,B])await p.waitForSelector('.pk-table');await A.waitForTimeout(2500);
 // corrections : poser 3, toucher place 1, changer, glisser une fiche, retirer
 await pose(A,[0,1,2]);log.push('A1 '+await billet(A));
 await pousse(A);await A.waitForTimeout(300);log.push('incomplet pousse -> toujours la: '+await billet(A));
 await pose(A,[3]);log.push('A2 '+await billet(A));
 await pousse(A,-20);await A.waitForTimeout(300);log.push('petite poussee -> '+await billet(A)+' composteur '+(await A.locator('.pk-dock .pk-composteur').innerText()));
 let p1=await A.centre('.pk-billet [data-place] >> nth=0'),p4=await A.centre('.pk-billet [data-place] >> nth=3');
 await A.glisse(p1[0],p1[1],p4[0]-p1[0],p4[1]-p1[1]+20,250,10,()=>A.screenshot({path:D+'04-glisse.png'}));await A.waitForTimeout(250);log.push('echange 1<->4 '+await billet(A));
 let r=await A.centre('[data-couleur="5"]');await A.glisse(r[0],r[1],p1[0]-r[0],p1[1]-r[1]+20,250,10);await A.waitForTimeout(250);log.push('violet glisse en 1 '+await billet(A));
 await A.tape('.pk-billet [data-place] >> nth=1');await pose(A,[4]);log.push('place 2 puis orange '+await billet(A));
 await pousse(A);await A.waitForTimeout(1200);await s(A,'05-scelle');
 const codeA=[5,4,2,0];
 await pose(B,[1,1,2,3]);await B.tape('.pk-dock .pk-composteur');const codeB=[1,1,2,3];
 await A.waitForSelector('.pk-plateau');await A.waitForTimeout(3500);
 // manche 1 : 3 essais chacun puis A trouve
 for(const [ga,gb] of [[[0,0,1,1],[0,1,2,3]],[[1,2,3,4],[5,5,4,4]],[[1,1,3,2],[5,4,0,2]]]){
  await pose(A,ga);await pousse(A);await pose(B,gb);await pousse(B);await A.waitForTimeout(3200)}
 log.push(`rangs A ${await rangs(A)} B ${await rangs(B)}`);await s(A,'06-jeu');await s(B,'06-jeu-lea');
 await A.tape(A.getByRole('button',{name:/Reprendre/}));log.push('reprendre '+await billet(A));
 // coupure reseau
 await A.context().setOffline(true);await A.evaluate(()=>window.dispatchEvent(new Event('offline')));await A.waitForTimeout(9000);await s(A,'07-coupure');await B.waitForTimeout(500);await s(B,'07-coupure-vue-par-lea');
 await A.context().setOffline(false);await A.evaluate(()=>window.dispatchEvent(new Event('online')));await A.waitForTimeout(6000);await s(A,'08-retour');log.push('apres retour '+await billet(A));
 for(let i=0;i<4;i++)await A.tape(A.getByRole('button',{name:/Retirer/}));
 await pose(A,codeB);await pousse(A);for(let i=1;i<9;i++){await A.waitForTimeout(350);await A.screenshot({path:D+'09-moment'+i+'.png'})}
 await A.waitForSelector('.pk-arrivee',{timeout:20000}).catch(()=>log.push('pas encore fin (l autre a droit a son essai ?)'));
 if(!await A.locator('.pk-arrivee').count()){await A.screenshot({path:D+'09-attente.png'});await pose(B,[0,0,0,0]);await pousse(B);await A.waitForSelector('.pk-arrivee',{timeout:20000})}
 await B.waitForSelector('.pk-arrivee');await A.waitForTimeout(2500);await s(A,'10-manche-gagnee');await s(B,'10-manche-perdue');
 await A.tape(A.getByRole('button',{name:'Revoir la table'}));await A.waitForTimeout(600);await s(A,'11-revoir');await A.tape('.pk-dock .pk-composteur');await A.waitForSelector('.pk-arrivee');
 await A.waitForTimeout(500);await A.tape('.pk-arrivee .pk-composteur');await A.waitForTimeout(900);await s(A,'12-attente');await B.tape('.pk-arrivee .pk-composteur');
 await A.waitForTimeout(3500);await s(A,'13-manche2');
 await pose(A,[0,1,2,3]);await pousse(A);await pose(B,[3,2,1,0]);await pousse(B);await A.waitForSelector('.pk-plateau');await A.waitForTimeout(3500);
 await pose(B,[0,0,0,0]);await pousse(B);await B.waitForTimeout(3000);
 await pose(A,[3,2,1,0]);await pousse(A);await A.waitForTimeout(6000);if(!await A.locator('.pk-terminus').count()){await pose(B,[1,1,1,1]);await pousse(B)}
 await A.waitForSelector('.pk-terminus',{timeout:20000});await B.waitForSelector('.pk-terminus');await A.waitForTimeout(3000);await s(A,'14-terminus-gagne',{hors:false});await s(B,'14-terminus-perdu',{hors:false});
 await A.tape(A.locator('.est-premiere'));await A.waitForSelector('.pk-salon');await A.waitForTimeout(1500);await A.tape('.pk-guichet .pk-composteur');await A.waitForSelector('.pk-atelier');await A.waitForTimeout(2500);await s(A,'15-rejoue');
 await B.waitForTimeout(500);await B.tape('.pk-tete .carnet button');await B.waitForTimeout(400);await B.tape(B.getByRole('button',{name:'Abandonner le match'}));await B.waitForTimeout(300);await s(B,'16-abandon',{hors:false});await B.tape(B.getByRole('button',{name:'Oui'}));await B.waitForTimeout(5000);await s(A,'17-apres-abandon',{hors:false});await s(B,'17-apres-abandon-lea',{hors:false});
}catch(e){log.push('KO EXC '+e.message.slice(0,500));await A.screenshot({path:D+'errA.png'});await B.screenshot({path:D+'errB.png'})}
log.push('console A '+A.err.join('|').slice(0,600));log.push('console B '+B.err.join('|').slice(0,300));
await b.close();console.log(log.join('\n'));
