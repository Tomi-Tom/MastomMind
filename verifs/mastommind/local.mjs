import {lancer,tel,T,mesurer,juge} from '../outils.mjs';
const [k='a',mode='tour']=process.argv.slice(2);
const D=`mastommind/local/${k}-${mode}-`;const U='http://localhost:5305/';const b=await lancer();const log=[];
const A=await tel(b,T[k]);let n=0;
const s=async(t,o)=>{await A.screenshot({path:`${D}${String(++n).padStart(2,'0')}-${t}.png`});juge(log,t,await mesurer(A),o)};
const pose=async(g)=>{for(const c of g)await A.tape(`[data-couleur="${c}"]`)};
const pousse=async()=>{const [x,y]=await A.centre('.pk-billet');await A.glisse(x,y,0,-70)};
const secretVisible=()=>A.evaluate(()=>document.querySelectorAll('.pk-atelier,.pk-dock').length);
const qui=async()=>(await A.locator('.pk-etiquette').allInnerTexts()).join(' | ').replace(/\s+/g,' ')+' / '+(await A.locator('.pk-fente').innerText());
const passe=async(sc,ph)=>{await A.waitForSelector('.pk-passage',{timeout:20000});log.push('  passage : '+await A.locator('.pk-passage h1').innerText()+' ; '+(await A.locator('.pk-passage main p').innerText()));if(ph)await s(ph);await A.waitForTimeout(800);await A.tape('.pk-passage .pk-composteur');await A.waitForSelector('.pk-atelier');await A.waitForTimeout(500);await sc()};
A.on('requestfailed',r=>log.push('  RATE '+r.url().slice(0,110)));
try{
 await A.goto(U);await A.waitForTimeout(2500);await A.tape(A.getByRole('radio',{name:/deux/}));await A.tape('.pk-guichet .pk-composteur');await A.waitForSelector('.pk-prenoms');await A.waitForTimeout(1500);await s('preparation');
 await A.locator('.pk-prenoms input').nth(0).fill('Tom');await A.locator('.pk-prenoms input').nth(1).fill('Léa');
 if(mode!='tour'){await A.tape('.pk-carte');await A.waitForTimeout(400);await s('reglages',{hors:false});await A.tape(A.getByRole('radio',{name:/Chacun son temps/}));await A.goBack();await A.waitForTimeout(400)}
 await A.context().setOffline(true);
 await A.tape('.pk-guichet .pk-composteur');
 // manche 1
 const c1=[0,1,2,3],c2=[5,5,4,1];let premier;
 await passe(async()=>{await pose(c1);await s('compose');
   premier=await A.locator('.pk-atelier h2').innerText();log.push('  '+premier);
   // verrou : arriere-plan
   await A.evaluate(()=>{Object.defineProperty(document,'visibilityState',{value:'hidden',configurable:true});document.dispatchEvent(new Event('visibilitychange'))});await A.waitForTimeout(150);
   log.push('  arriere-plan : atelier visible = '+await secretVisible());
   await A.evaluate(()=>{Object.defineProperty(document,'visibilityState',{value:'visible',configurable:true});document.dispatchEvent(new Event('visibilitychange'))});await A.waitForTimeout(300);
   log.push('  retour : atelier visible = '+await secretVisible());
   await A.waitForTimeout(800);await A.tape('.pk-passage .pk-composteur');await A.waitForSelector('.pk-atelier');log.push('  fiches gardees apres verrou : '+await A.locator('.pk-billet .fiche').count());
   const v=A.viewportSize();await A.setViewportSize({width:v.height,height:v.width});await A.waitForTimeout(400);log.push('  rotation : atelier visible = '+await secretVisible());await A.setViewportSize(v);await A.waitForTimeout(400);
   await A.context().setOffline(false);await A.reload();await A.waitForTimeout(2500);log.push('  rechargement : atelier visible = '+await secretVisible()+' passage '+await A.locator('.pk-passage').count());await A.context().setOffline(true);
   await A.waitForSelector('.pk-passage');await A.waitForTimeout(800);await A.tape('.pk-passage .pk-composteur');
   await A.waitForSelector('.pk-atelier');await pose(c1);await pousse();},'passage');
 if(mode=='tour'){
  await passe(async()=>{await pose(c2);await A.tape('.pk-dock .pk-composteur')});
  await A.waitForSelector('.pk-plateau');await A.waitForTimeout(2500);await s('table');log.push('  '+await qui());
  const dom=await A.evaluate(()=>document.body.innerHTML.includes('Violet, hexagone, place'));
  for(let i=0;i<3;i++){for(const g of [[0,0,1,1],[2,2,3,3]]){await pose(g);await pousse();await A.waitForTimeout(700);if(i==1)await A.screenshot({path:D+'verdict.png'});await A.waitForTimeout(2600);log.push('  '+await qui())}}
  await s('jeu');
  await A.context().setOffline(false);await A.reload();await A.waitForTimeout(2500);log.push('  apres rechargement '+await qui()+' rangs '+await A.locator('.pk-rang:not(.pk-rang--futur)').count());await A.context().setOffline(true);
  await pose(c2);await pousse();await A.waitForTimeout(4500);
  if(!await A.locator('.pk-arrivee').count()){await s('dernier-droit');log.push('  dernier essai: '+await qui());await pose([1,1,1,1]);await pousse()}
 } else {
  await A.waitForSelector('.pk-plateau');await A.waitForTimeout(2500);await s('table');log.push('  '+await qui());
  await pose([0,0,1,1]);await pousse();await A.waitForTimeout(3000);await pose(c1);await pousse();
  await passe(async()=>{await pose(c2);await pousse()},'passage2');
  await A.waitForSelector('.pk-plateau');await A.waitForTimeout(2500);await s('table2');log.push('  '+await qui());
  await pose([2,2,3,3]);await pousse();await A.waitForTimeout(3000);await pose([2,2,3,3]);await pousse();
 }
 await A.waitForSelector('.pk-arrivee',{timeout:20000});await A.waitForTimeout(3000);await s('arrivee');log.push('  '+(await A.locator('.pk-arrivee').innerText()).replace(/\s+/g,' '));
 // manche 2 et suivantes jusqu'au terminus : on joue au hasard des codes connus
 for(let m=0;m<4;m++){await A.tape('.pk-arrivee .pk-composteur');const codes={};
  if(mode=='tour'){for(const i of [0,1])await passe(async()=>{const nom=(await A.locator('.pk-atelier h2').innerText()).split(',')[0];codes[nom]=i?[3,3,2,2]:[4,4,0,0];await pose(codes[nom]);await pousse()});
   await A.waitForSelector('.pk-plateau');await A.waitForTimeout(2500);
   for(let i=0;i<4&&!await A.locator('.pk-arrivee').count();i++){const f=await A.locator('.pk-fente').innerText();const g=/Tom/.test(f)?codes['Léa']:[1,1,1,1];await pose(g);await pousse();await A.waitForTimeout(4500)}
  } else {for(const i of [0,1]){let nom;await passe(async()=>{nom=(await A.locator('.pk-atelier h2').innerText()).split(',')[0];await pose([3,3,2,2]);await pousse()});await A.waitForSelector('.pk-plateau');await A.waitForTimeout(2500);
    if(nom=='Tom'){await pose([1,1,1,1]);await pousse();await A.waitForTimeout(3500);if(!await A.locator('.pk-arrivee,.pk-passage').count()){await pose([3,3,2,2]);await pousse()}}else{await pose([3,3,2,2]);await pousse()}await A.waitForTimeout(3500);if(await A.locator('.pk-arrivee').count())break}}
  await A.waitForSelector('.pk-arrivee',{timeout:20000});await A.waitForTimeout(2500);log.push('  '+(await A.locator('.pk-arrivee').innerText()).replace(/\s+/g,' ').slice(0,200));
  if(await A.locator('.pk-terminus').count())break;}
 await s('terminus',{hors:false});
 await A.tape(A.locator('.est-premiere'));await A.waitForSelector('.pk-passage');await A.waitForTimeout(900);await s('rejoue');
 await A.tape('.carnet button');await A.waitForTimeout(400);await A.tape(A.getByRole('button',{name:'Terminer la partie'}));await A.waitForTimeout(1200);log.push('retour '+A.url());
 await A.tape(A.getByRole('radio',{name:/deux/}));await A.tape('.pk-guichet .pk-composteur');await A.waitForSelector('.pk-prenoms');log.push('prenoms retenus '+await A.locator('.pk-prenoms input').evaluateAll(l=>l.map(e=>e.value).join(',')));
}catch(e){log.push('KO EXC '+e.message.slice(0,500));await A.screenshot({path:D+'err.png'})}
log.push('console '+A.err.join('|').slice(0,600));await b.close();console.log(log.join('\n'));
