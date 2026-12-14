/* CETI plantlab ops layer: per-tier grow lamps + power optimization,
   Mya voice lines (pre-rendered Mya-03), visual-novel custodian bubble
   with green sysop action buttons, and the Facebook Marketplace
   recoup simulation. Loaded after the custodian script. */
(function(){
'use strict';
const $id=id=>document.getElementById(id);
const tty=s=>{try{if(typeof ttyLine==='function')ttyLine(s)}catch(e){}};
const chainCommit=p=>{try{if(window.__chainCommit)window.__chainCommit(p)}catch(e){}};
const stamp=()=>({sim_day:1+Math.floor(S.h/24),sim_hour:S.h});
const say=(t,c)=>{try{if(window.__say)window.__say(t,c)}catch(e){}};
window.__sysopName=()=>{try{return localStorage.getItem('ceti-plantlab-sysop')||'sysop'}catch(e){return 'sysop'}};
let namePending=false;
function gotoTerminal(){
 const form=$id('ttyForm');const cmd=$id('cmd');
 if(form&&cmd){
  const lap=form.closest('details');if(lap)lap.open=true;
  const led=$id('lapled');if(led&&led.textContent.includes('OFFLINE')){const b=$id('boot');if(b)b.click()}
  const tabBtn=document.querySelector('[data-tab="terminal"]');if(tabBtn)tabBtn.click();
  form.scrollIntoView({behavior:'smooth',block:'center'});
  cmd.value='/sysopname: ';
  setTimeout(()=>{cmd.focus();try{cmd.setSelectionRange(cmd.value.length,cmd.value.length)}catch(e){}},350);
  tty('[MYA] type your 8-letter sysop name above and press EXEC');
 }else{
  const q=$id('question');const f=$id('chatForm');if(f)f.scrollIntoView({behavior:'smooth',block:'center'});if(q){q.value='/sysopname: ';q.focus()}
 }
}
function setPromptName(){const pr=document.querySelector('#ttyForm .prompt');if(pr)pr.textContent=window.__sysopName().toLowerCase()+'@ceti:~$'}
window.__sysopNamed=w=>{namePending=false;setAction(null);setPromptName();tty('[MYA] sysop name set: '+w)};
const AVATAR='__MYA_FACE_URI__';
/* ---------- voice (pre-rendered Mya-03 clips) ---------- */
const VOICE={on:true,el:null,last:''};
function playLine(name){
 if(!VOICE.on)return;
 try{
  if(!VOICE.el)VOICE.el=new Audio();
  VOICE.el.src='audio/'+name+'.mp3';VOICE.last=name;
  const p=VOICE.el.play();if(p&&p.catch)p.catch(()=>{});
 }catch(e){}
}
window.__playLine=playLine;
/* ---------- grow lamps: 3 racks x two 20W lamps, board-controlled ---------- */
let LAMP_W=20;const LAMP_LUX=4500,KWH_CAD=0.13;let TANK_CAP=5000,TANK_LOW=800;
const LAMPS=[[true,true],[true,true],[true,true]];
let lampManual=false,lampTarget=7500;
const POW={wh:0,dayWh:0,day:1,lastH:0};
const lampsOn=t=>LAMPS[t].filter(Boolean).length;
const totalWatts=()=>LAMPS.flat().filter(Boolean).length*LAMP_W;
function winLuxNow(){
 const hour=S.h%24;const sun=Math.max(0,Math.sin(Math.PI*(hour-7)/10))*((hour>=7&&hour<=17)?1:0);
 const w=window.WX?WX.at(S.h):{sunFactor:1};
 return Math.round(sun*+$id('lightSet').value*(w?w.sunFactor:1));
}
window.__plantLux=i=>winLuxNow()+lampsOn(Math.floor(i/3))*LAMP_LUX;
function setLamps(next,why){
 const before=JSON.stringify(LAMPS);
 for(let t=0;t<3;t++)for(let l=0;l<2;l++)LAMPS[t][l]=!!next[t][l];
 if(JSON.stringify(LAMPS)===before)return;
 const w=totalWatts();
 log('LAMPS',why+' · racks '+LAMPS.map((r,t)=>'T'+(t+1)+':'+lampsOn(t)).join(' ')+' · '+w+' W');
 tty('[LAMPS] '+why+' · '+w+'W · day '+(POW.dayWh/1000).toFixed(2)+' kWh');
 chainCommit({kind:'lamp_power',why,lamps:LAMPS.map(r=>r.map(x=>x?1:0)),watts:w,day_kwh:+(POW.dayWh/1000).toFixed(3),...stamp()});
 renderLampBoard();
}
function tierNeed(t){
 let need=0;for(let i=t*3;i<t*3+3;i++){const p=S.plants[i];if(p&&!p.dead)need+=p.growth<0.73?1:0.35}
 return need;
}
function lampOptimize(target){
 if(lampManual)return;
 lampTarget=target||lampTarget;
 const hour=S.h%24,win=winLuxNow(),day=Math.floor(S.h/24);
 const next=[[false,false],[false,false],[false,false]];
 if(hour>=21||hour<6){
  /* partial night: at most 2 lamps total, rotated by day, favouring neediest racks */
  const order=[0,1,2].sort((a,b)=>tierNeed(b)-tierNeed(a));
  const rot=order[day%3];next[rot][0]=true;
  const second=order.find(t=>t!==rot&&tierNeed(t)>0.4);if(second!==undefined)next[second][0]=true;
  setLamps(next,'partial night rotation');
 }else{
  const deficit=Math.max(0,lampTarget-win);
  let per=Math.min(2,Math.round(deficit/LAMP_LUX));
  for(let t=0;t<3;t++){const n=tierNeed(t)<=0?0:per;for(let l=0;l<n;l++)next[t][l]=true}
  setLamps(next,'target '+lampTarget+' lux · window '+win);
 }
}
window.__lampOptimize=lampOptimize;
function renderLampBoard(){
 const el=$id('lampBoard');if(!el)return;
 el.querySelectorAll('[data-lamp]').forEach(b=>{
  const[t,l]=b.dataset.lamp.split('-').map(Number);const on=LAMPS[t][l];
  b.textContent='T'+(t+1)+'·L'+(l+1)+(on?' ON':' OFF');
  b.style.background=on?'#17351f':'#101a20';b.style.color=on?'#39ff14':'#8ba6ae';b.style.borderColor=on?'#2c7a3f':'#2b3f4a';
 });
 const w=totalWatts();
 $id('lampPower').textContent=w+' W now · today '+(POW.dayWh/1000).toFixed(2)+' kWh (≈ CA$'+(POW.dayWh/1000*KWH_CAD).toFixed(2)+') · total '+(POW.wh/1000).toFixed(1)+' kWh';
 $id('lampAuto').textContent=lampManual?'AUTO LAMPS: OFF (manual)':'AUTO LAMPS: ON';
}
function buildLampBoard(){
 const panel=$id('hardwarePanel');if(!panel)return;
 const div=document.createElement('div');div.id='lampBoard';
 div.style.cssText='margin-top:10px;border:1px solid #253a46;background:#0b1318;padding:10px';
 div.innerHTML='<div style="font:11px ui-monospace,monospace;letter-spacing:.12em;color:#71f5e6">GROW LAMP BOARD · 3 RACKS × 2 × 20W · BOARD-CONTROLLED</div>'
 +'<div style="display:flex;flex-wrap:wrap;gap:6px;margin:8px 0">'
 +[0,1,2].map(t=>[0,1].map(l=>'<button data-lamp="'+t+'-'+l+'" style="font-size:11px;padding:6px 8px"></button>').join('')).join('')
 +'<button id="lampAuto" style="font-size:11px;padding:6px 8px">AUTO LAMPS: ON</button></div>'
 +'<div id="lampPower" style="font:12px ui-monospace,monospace;color:#9fc6cf"></div>'
 +'<div style="font-size:11px;color:#8ba6ae;margin-top:4px">Mya optimizes lamp use against window light and rack need; at night she runs a partial rotation (max 2 lamps) so the herbs get dark rest and the power bill stays low. Toggle a lamp to take manual control.</div>';
 panel.appendChild(div);
 div.querySelectorAll('[data-lamp]').forEach(b=>b.onclick=()=>{
  const[t,l]=b.dataset.lamp.split('-').map(Number);lampManual=true;
  const next=LAMPS.map(r=>r.slice());next[t][l]=!next[t][l];
  setLamps(next,'sysop manual toggle');renderLampBoard();
 });
 $id('lampAuto').onclick=()=>{lampManual=false;lampOptimize(lampTarget);renderLampBoard();tty('[LAMPS] auto optimization resumed')};
 renderLampBoard();
}
/* ---------- env re-wrap: per-tier lux ---------- */
(function(){
 const origEnv=window.env;
 window.env=function(){const e=origEnv();const win=winLuxNow();const avg=LAMPS.flat().filter(Boolean).length/3*LAMP_LUX;e.lux=Math.round(win+avg);e.lamp=LAMPS.flat().some(Boolean);e.winLux=win;return e};
})();
/* ---------- marketplace recoup simulation ---------- */
const SETUP_COST=177.37,UNIT_G=10,UNIT_PRICE=5;
const MKT={listings:[],sales:0,revenue:0,recouped:false,saleDays:[],resDay:0,resCount:0};
const ECON={btcPrice:140000,sats:0,fund:0,split:false,paybackDay:0,proposed:false,upgrades:{}};
const UPGRADES=[
 {id:'seeds',name:'Premium seed stock',cost:25,desc:'+20% harvest yield'},
 {id:'lamps',name:'High-efficiency lamp boards',cost:40,desc:'20W → 14W per lamp, same light'},
 {id:'reservoir',name:'10 L reservoir',cost:30,desc:'double the jug, half the refills'},
 {id:'co2',name:'CO2 + climate kit',cost:60,desc:'faster growth, steadier health'}
];
const elecCost=()=>POW.wh/1000*KWH_CAD;
const netPosition=()=>MKT.revenue-elecCost()-SETUP_COST;
const weekRevenue=()=>{const day=1+Math.floor(S.h/24);return MKT.saleDays.filter(x=>x>day-7).length*UNIT_PRICE};
function mktRender(){
 const el=$id('mktPanel');if(!el)return;
 const pct=Math.min(100,MKT.revenue/SETUP_COST*100);
 $id('mktStats').innerHTML='Revenue <strong style="color:#39ff14">CA$'+MKT.revenue.toFixed(2)+'</strong> · '+MKT.sales+' sale(s) · setup CA$'+SETUP_COST.toFixed(2)+' · net <strong style="color:'+(MKT.revenue>=SETUP_COST?'#39ff14':'#ffb000')+'">CA$'+(MKT.revenue-SETUP_COST).toFixed(2)+'</strong>';
 $id('mktBar').style.width=pct+'%';
 $id('mktPct').textContent=pct.toFixed(0)+'% recouped'+(ECON.paybackDay?' · PAYBACK DAY '+ECON.paybackDay+' · RUNNING IN THE BLACK':' · '+(Math.ceil(Math.max(0,-netPosition())/UNIT_PRICE))+' sale(s) to break even');
 const wr=weekRevenue();const eta=ECON.paybackDay?'':(wr>0?' · payback ETA ≈ Day '+(1+Math.floor(S.h/24)+Math.ceil(-netPosition()/wr*7)):'');
 $id('econStats').innerHTML='Electricity '+(POW.wh/1000).toFixed(2)+' kWh · CA$'+elecCost().toFixed(2)+' · last 7 days CA$'+wr.toFixed(2)+' revenue'+eta+'<br>Net position <strong style="color:'+(netPosition()>=0?'#39ff14':'#ffb000')+'">CA$'+netPosition().toFixed(2)+'</strong>'+(ECON.paybackDay?' · upgrade fund CA$'+ECON.fund.toFixed(2):'');
 $id('btcStats').innerHTML=ECON.paybackDay?('₿ Treasury: <strong style="color:#f7931a">'+ECON.sats.toLocaleString()+' sats</strong> ≈ CA$'+(ECON.sats/1e8*ECON.btcPrice).toFixed(2)+' · BTC CA$'+Math.round(ECON.btcPrice).toLocaleString()+' · '+(ECON.split?'50% split ACTIVE':'split not yet enabled')+'<br><span style="color:#8ba6ae">Simulated treasury — real Bitcoin purchases stay in the wallet of the sysop.</span>'):'₿ Treasury opens at payback: Mya will propose storing 50% of earnings in Bitcoin for future CETI projects.';
 const up=$id('upList');up.innerHTML='';
 UPGRADES.forEach(u=>{
  const owned=ECON.upgrades[u.id];
  const row=document.createElement('div');row.style.cssText='display:flex;align-items:center;gap:8px;padding:3px 0;font:12px ui-monospace,monospace';
  row.innerHTML='<span style="flex:1">'+u.name+' <span style="color:#8ba6ae">— '+u.desc+'</span></span><span style="color:#9fc6cf">CA$'+u.cost+'</span>';
  const b=document.createElement('button');b.style.cssText='font-size:11px;padding:5px 9px';
  if(owned){b.textContent='INSTALLED';b.disabled=true}
  else if(ECON.fund>=u.cost){b.textContent='Install';b.style.background='#17351f';b.style.color='#39ff14';b.style.borderColor='#2c7a3f';b.onclick=()=>buyUpgrade(u)}
  else{b.textContent=ECON.paybackDay?'need CA$'+u.cost:'after payback';b.disabled=true}
  row.appendChild(b);up.appendChild(row);
 });
 const inv=$id('mktInv');inv.innerHTML='';
 profiles.forEach((p,i)=>{
  const g=S.inventory[i]||0;const listed=MKT.listings.some(l=>l.i===i);
  const row=document.createElement('div');row.style.cssText='display:flex;align-items:center;gap:8px;padding:3px 0;font:12px ui-monospace,monospace';
  row.innerHTML='<span style="flex:1">'+p.name+'</span><span style="color:#9fc6cf">'+g+' g</span>';
  const b=document.createElement('button');b.style.cssText='font-size:11px;padding:5px 9px';
  if(listed){b.textContent='LISTED…';b.disabled=true}
  else if(g>=UNIT_G){b.textContent='List 10g · $5';b.style.background='#17351f';b.style.color='#39ff14';b.style.borderColor='#2c7a3f';b.onclick=()=>listHerb(i)}
  else{b.textContent='need 10g';b.disabled=true}
  row.appendChild(b);inv.appendChild(row);
 });
 const ll=$id('mktListings');
 ll.textContent=MKT.listings.length?MKT.listings.map(l=>'• '+profiles[l.i].name+' 10g listed Day '+l.day+' — buyer expected ~'+Math.max(0,Math.round(l.sellAt-S.h))+'h').join('\n'):'No active listings. Harvest 10g of a herb, then list it.';
}
function buyUpgrade(u){
 if(ECON.fund<u.cost||ECON.upgrades[u.id])return;
 ECON.fund-=u.cost;ECON.upgrades[u.id]=true;
 if(u.id==='lamps')LAMP_W=14;
 if(u.id==='reservoir'){TANK_CAP=10000;TANK_LOW=1600}
 chainCommit({kind:'upgrade_purchase',upgrade:u.id,cost_cad:u.cost,fund_cad:+ECON.fund.toFixed(2),...stamp()});
 log('UPGRADE',u.name+' installed · CA$'+u.cost);
 say('Upgrade installed: '+u.name+'. '+u.desc+'. The greenhouse just bought itself a better future, '+window.__sysopName()+'.');
 mktRender();render();
}
function listHerb(i){
 if((S.inventory[i]||0)<UNIT_G)return;
 S.inventory[i]-=UNIT_G;
 const l={i,day:1+Math.floor(S.h/24),sellAt:S.h+4+Math.random()*10};
 MKT.listings.push(l);
 log('MARKETPLACE','Listed 10g '+profiles[i].name+' for CA$5 (Facebook Marketplace sim)');
 chainCommit({kind:'marketplace_list',herb:profiles[i].id,grams:UNIT_G,price_cad:UNIT_PRICE,...stamp()});
 playLine('listing');mktRender();render();
}
/* resolve sales in sim time (every tick hour), not only on the 1s real-time ops interval,
   so fast-forward speeds cannot strand listings */
try{const _tick0=tick;tick=function(n){_tick0(n);try{mktTick()}catch(e){}}}catch(e){}
function mktTick(){
 let changed=false;
 const today=1+Math.floor(S.h/24);
 if(MKT.resDay!==today){MKT.resDay=today;MKT.resCount=0}
 for(const l of[...MKT.listings]){
  if(S.h>=l.sellAt){
   /* realistic demand: about one buyer a day, sometimes a second */
   if(MKT.resCount>=1&&!(MKT.resCount===1&&Math.random()<.1)){l.sellAt=S.h+6;continue}
   MKT.resCount++;
   MKT.listings.splice(MKT.listings.indexOf(l),1);changed=true;
   if(Math.random()<0.85){
    MKT.sales++;MKT.revenue+=UNIT_PRICE;MKT.saleDays.push(today);
    if(ECON.paybackDay){
     if(ECON.split){const half=UNIT_PRICE/2;ECON.sats+=Math.round(half/ECON.btcPrice*1e8);ECON.fund+=half}
     else ECON.fund+=UNIT_PRICE;
    }
    log('MARKETPLACE','SOLD 10g '+profiles[l.i].name+' · +CA$5 · revenue CA$'+MKT.revenue.toFixed(2));
    chainCommit({kind:'marketplace_sale',herb:profiles[l.i].id,grams:UNIT_G,price_cad:UNIT_PRICE,revenue_cad:MKT.revenue,...stamp()});
    playLine('sale');say('Sold 10g of '+profiles[l.i].name+' on the marketplace — CA$5 back toward the build. Revenue CA$'+MKT.revenue.toFixed(2)+' of CA$'+SETUP_COST.toFixed(2)+'.');
    if(!MKT.recouped&&netPosition()>=0){MKT.recouped=true;ECON.paybackDay=today;playLine('recoup');
     chainCommit({kind:'payback',day:today,revenue_cad:MKT.revenue,electricity_cad:+elecCost().toFixed(2),...stamp()});
     say('Payback, '+window.__sysopName()+'. Revenue CA$'+MKT.revenue.toFixed(2)+' has covered the CA$'+SETUP_COST.toFixed(2)+' build and CA$'+elecCost().toFixed(2)+' of electricity. From here the greenhouse earns. I propose we store 50% of earnings in Bitcoin for future CETI projects, and put the rest toward upgrades.');
     ECON.proposed=true;
    }
   }else{
    S.inventory[l.i]+=UNIT_G;
    log('MARKETPLACE','Buyer no-show for '+profiles[l.i].name+' · 10g returned to inventory');
    chainCommit({kind:'marketplace_noshow',herb:profiles[l.i].id,...stamp()});
    playLine('noshow');
   }
  }
 }
 if(changed){mktRender();render()}
}
function buildMarketplace(){
 const sec=document.createElement('details');sec.className='panel accordion wide';sec.id='mktPanel';sec.style.gridColumn='1/-1';
 sec.innerHTML='<summary>MARKETPLACE / RECOUP THE BUILD</summary>'
 +'<div style="padding:4px 2px"><div id="mktStats" style="font:12px ui-monospace,monospace;line-height:1.7"></div>'
 +'<div style="height:10px;background:#101a20;border:1px solid #253a46;margin:6px 0"><div id="mktBar" style="height:100%;width:0%;background:#39ff14;transition:width .6s"></div></div>'
 +'<div id="mktPct" style="font:11px ui-monospace,monospace;color:#9fc6cf"></div>'
 +'<div id="mktInv" style="margin-top:8px"></div>'
 +'<div id="econStats" style="font:11px ui-monospace,monospace;color:#9fc6cf;line-height:1.7;margin-top:6px"></div>'
 +'<div id="btcStats" style="font:11px ui-monospace,monospace;color:#9fc6cf;line-height:1.7;margin-top:4px"></div>'
 +'<div style="font:11px ui-monospace,monospace;letter-spacing:.12em;color:#71f5e6;margin-top:8px">UPGRADES — BOUGHT WITH EARNINGS</div>'
 +'<div id="upList" style="margin-top:4px"></div>'
 +'<div id="mktListings" style="font:11px ui-monospace,monospace;color:#8ba6ae;white-space:pre-line;margin-top:6px"></div>'
 +'<div style="font-size:11px;color:#8ba6ae;margin-top:6px">Simulation: 10g herb units at CA$5, about one buyer a day (1 in 7 no-shows) — roughly CA$30–40 a week once herbs mature around week 3. Electricity runs a few dollars a month. Payback lands near two months; after that, earnings split between a Bitcoin treasury and upgrades.</div></div>';
 const anchor=$id('chainPanel');if(anchor)anchor.after(sec);else document.querySelector('main').appendChild(sec);
 mktRender();
}
/* ---------- visual-novel bubble + green sysop actions ---------- */
let bubbleClosed=false;let bubbleClosedUntil=0;let bubbleHideT=null;let snoozedAction='';
const ACT={refillPrompted:false,deadPrompted:{},harvestPrompted:{},lastDay:1};
function rebuildBubble(){
 const b=$id('myaBubble');if(!b)return;
 b.style.pointerEvents='auto'; /* original bubble was pointer-events:none (text overlay) — buttons need hits */
 /* overlay the bubble on the 3D habitat canvas */
 const garden=$id('garden');let host=null;
 if(garden){host=garden.parentElement;
  if(!host.classList.contains('habitatWrap')){const wrap=document.createElement('div');wrap.className='habitatWrap';wrap.style.position='relative';garden.parentNode.insertBefore(wrap,garden);wrap.appendChild(garden);host=wrap}}
 if(host){host.appendChild(b);
  b.style.cssText='position:absolute;left:10px;right:10px;bottom:10px;z-index:30;pointer-events:auto;background:rgba(4,18,14,.92);border:1px solid #71f5e6;border-radius:10px;padding:10px;box-shadow:0 6px 24px rgba(0,0,0,.55)'}
 const prevText=($id('myaSay')||{}).textContent||'';
 b.innerHTML='<div style="display:flex;gap:10px;align-items:flex-start">'
 +'<img src="'+AVATAR+'" alt="Mya" style="width:54px;height:54px;border-radius:50%;border:2px solid #71f5e6;object-fit:cover;flex:0 0 auto"/>'
 +'<div style="flex:1;min-width:0"><div style="font:10px ui-monospace,monospace;letter-spacing:.14em;color:#71f5e6">MYA · CUSTODIAN</div>'
 +'<div id="myaSay" style="margin-top:2px"></div>'
 +'<div id="myaAction" style="margin-top:8px"></div>'
 +'<div style="display:flex;justify-content:flex-end;margin-top:6px"><button id="myaClose" style="font-size:11px;padding:3px 9px">✕ Close</button></div>'
 +'</div></div>';
 if(prevText)$id('myaSay').textContent=prevText;
 const closeIt=e=>{if(e){e.stopPropagation();e.preventDefault()}bubbleClosed=true;bubbleClosedUntil=Date.now()+45000;const ab=document.querySelector('#myaAction button');snoozedAction=ab?ab.textContent:'';b.style.display='none'};
 $id('myaClose').addEventListener('pointerdown',closeIt);$id('myaClose').addEventListener('click',closeIt);
 const obs=new MutationObserver(()=>{
  if(Date.now()<bubbleClosedUntil){b.style.display='none';return} /* manual close suppresses routine popups briefly */
  bubbleClosed=false;b.style.display='';
  clearTimeout(bubbleHideT);
  bubbleHideT=setTimeout(()=>{const a=$id('myaAction');if(!a||!a.children.length)b.style.display='none'},9000);
 });
 obs.observe($id('myaSay'),{childList:true,characterData:true,subtree:true});
}
function setAction(label,fn){
 const a=$id('myaAction');if(!a)return;
 a.innerHTML='';
 if(!label)return;
 const btn=document.createElement('button');
 btn.textContent=label;
 btn.style.cssText='background:#1d5c2e;color:#eaffea;border:1px solid #39ff14;font-weight:700;padding:9px 14px;font-size:13px;width:100%';
 btn.onclick=fn;a.appendChild(btn);
 clearTimeout(bubbleHideT); /* action prompts stay until acted on or closed */
 const b=$id('myaBubble');
 if(b){const snoozed=Date.now()<bubbleClosedUntil&&label===snoozedAction;
  if(!snoozed){bubbleClosed=false;bubbleClosedUntil=0;b.style.display=''}}
}
function opsTick(){
 const bb=$id('myaBubble');if(bb&&Date.now()<bubbleClosedUntil&&bb.style.display!=='none')bb.style.display='none';
 /* power accounting */
 const dh=Math.max(0,S.h-POW.lastH);POW.lastH=S.h;
 if(dh>0){const wh=totalWatts()*dh;POW.wh+=wh;POW.dayWh+=wh}
 const day=1+Math.floor(S.h/24);
 if(day!==POW.day){log('POWER','Day '+(day-1)+' lamps used '+(POW.dayWh/1000).toFixed(2)+' kWh ≈ CA$'+(POW.dayWh/1000*KWH_CAD).toFixed(2));POW.day=day;POW.dayWh=0;lampOptimize(lampTarget);
  ECON.btcPrice=Math.max(60000,Math.min(400000,ECON.btcPrice*(1+(Math.random()-.47)*.04)))}
 if(ECON.upgrades.co2){S.plants.forEach(pl=>{if(!pl.dead)pl.growth=Math.min(1,pl.growth+.00035)})}
 if(day!==ACT.lastDay){ACT.lastDay=day;playLine('morning')}
 /* green sysop actions, priority: name > refill > replant > harvest */
 if(namePending){setAction('✏️ Set sysop name',()=>gotoTerminal());return}
 if(ECON.proposed&&!ECON.split){setAction('₿ Store 50% of earnings in Bitcoin',()=>{ECON.split=true;chainCommit({kind:'btc_treasury_start',split_pct:50,btc_price_cad:Math.round(ECON.btcPrice),...stamp()});say('Treasury open. Half of every sale now converts to Bitcoin at the simulated market price and is sealed on the chain. The other half funds upgrades. This is how CETI buys its own future hardware.');setAction(null);mktRender()});return}
 if(S.tank<TANK_LOW){
  setAction('💧 Refill reservoir ('+Math.round(S.tank)+' mL left)',()=>{
   S.tank=TANK_CAP;log('REFILL','Sysop refilled reservoir to '+(TANK_CAP/1000).toFixed(1)+' L');chainCommit({kind:'sysop_refill',tank_ml:TANK_CAP,...stamp()});
   playLine('refill_done');say('Thank you, '+window.__sysopName()+' — reservoir topped up to 5 litres. The herbs are safe.');setAction(null);render();
  });
  if(!ACT.refillPrompted){ACT.refillPrompted=true;playLine('refill');say(window.__sysopName()+', the reservoir is running low — '+Math.round(S.tank)+' mL left. Tap the green button to refill the jug.')}
 }else{
  ACT.refillPrompted=false;
  const deadI=S.plants.findIndex(p=>p.dead);
  const readyI=S.plants.findIndex(p=>!p.dead&&p.growth>=0.73&&p.health>=40);
  if(deadI>=0){
   const p=S.plants[deadI];
   setAction('🌱 Replant '+p.name,()=>{replant(deadI);playLine('replant_done');say(p.name+' replanted. New roots, new chance — I will watch it closer.');setAction(null)});
   if(!ACT.deadPrompted[p.id]){ACT.deadPrompted[p.id]=true;playLine('replant')}
  }else if(readyI>=0){
   const p=S.plants[readyI];
   setAction('🌿 Harvest '+p.name,()=>{if(harvest(readyI)){playLine('harvest_done');say(p.name+' harvested and sealed on the chain. '+(S.inventory[readyI]>=10?'You have 10g ready to list on the marketplace.':''));}setAction(null);mktRender()});
   if(!ACT.harvestPrompted[p.id]){ACT.harvestPrompted[p.id]=true;playLine('harvest_'+p.id)}
  }else setAction(null);
  S.plants.forEach(p=>{if(p.growth<0.73)ACT.harvestPrompted[p.id]=false;if(!p.dead)ACT.deadPrompted[p.id]=false});
 }
 mktTick();
 if($id('lampPower'))renderLampBoard();
}
window.__mkt=MKT;window.__lamps=LAMPS;window.__pow=POW;window.__econ=ECON;window.__listHerb=listHerb;
const _harvest=window.harvest;
window.harvest=function(i){const before=S.inventory[i]||0;const r=_harvest(i);if(r&&ECON.upgrades.seeds){const gained=(S.inventory[i]||0)-before;const bonus=Math.round(gained*.2);if(bonus>0){S.inventory[i]+=bonus;log('UPGRADE','Premium seeds bonus +'+bonus+'g '+profiles[i].name)}}return r};
window.__opsSummary=()=>' Marketplace: '+MKT.sales+' sale(s), CA$'+MKT.revenue.toFixed(2)+' of CA$'+SETUP_COST.toFixed(2)+' recouped. Lamp power total '+(POW.wh/1000).toFixed(1)+' kWh (≈ CA$'+(POW.wh/1000*KWH_CAD).toFixed(2)+').';
window.__opsTelemetry=()=>' Lamps per rack: '+LAMPS.map((r,t)=>'T'+(t+1)+':'+lampsOn(t)+'/2').join(' ')+' ('+totalWatts()+'W, today '+(POW.dayWh/1000).toFixed(2)+' kWh). Marketplace revenue CA$'+MKT.revenue.toFixed(2)+' / CA$'+SETUP_COST.toFixed(2)+' ('+MKT.sales+' sales). Inventory grams: '+profiles.map((p,i)=>p.id+' '+(S.inventory[i]||0)).join(', ')+'.';
/* ---------- init ---------- */
function init(){
 rebuildBubble();
 buildLampBoard();
 buildMarketplace();
 const bar=$id('custBar');
 if(bar){const vb=document.createElement('button');vb.id='voiceToggle';vb.style.cssText='font-size:11px;padding:5px 9px';vb.textContent='Voice ON';
  vb.onclick=()=>{VOICE.on=!VOICE.on;vb.textContent=VOICE.on?'Voice ON':'Voice OFF';if(!VOICE.on&&VOICE.el)VOICE.el.pause()};
  bar.insertBefore(vb,$id('musicToggle'));}
 lampOptimize(7500);
 setInterval(()=>{try{opsTick()}catch(e){}},1000);
 setInterval(()=>{try{mktRender()}catch(e){}},5000);
 const barLabel=bar?bar.querySelector('span'):null;if(barLabel){barLabel.style.cursor='pointer';barLabel.title='Show Mya dialogue';barLabel.onclick=()=>{bubbleClosed=false;const bb=$id('myaBubble');if(bb)bb.style.display=''}};
 /* first-run greeting: ask the sysop for a name */
 try{
  const existingName=localStorage.getItem('ceti-plantlab-sysop');setPromptName();
  if(!existingName){
   namePending=true;
   setTimeout(()=>{if(!namePending)return;say('Welcome to the greenhouse. I am Mya, your custodian. Before we begin, sysop — what name shall I call you? Tap my message and type any word of 2 to 8 letters.');playLine('greeting');tty('[MYA] first-run greeting · awaiting sysop name');if(window.__chainCommit)__chainCommit({kind:'greeting',sim_day:1,sim_hour:S.h})},3200);
   const b=$id('myaBubble');if(b)b.addEventListener('click',e=>{if(namePending&&e.target.id!=='myaClose')gotoTerminal()});
  }else if(!localStorage.getItem('ceti-plantlab-greeted')){
   localStorage.setItem('ceti-plantlab-greeted','1');
   setTimeout(()=>{say('Welcome back, '+existingName+'. The greenhouse kept running while you were away — check the chain below for everything I did.');tty('[MYA] welcome back, '+existingName)},3200);
  }
 }catch(e){}
 /* background model load: start Qwen without blocking the sim */
 try{
  if(typeof modelReady!=='undefined'&&!modelReady){
   const kick=()=>{const lb=$id('load');if(lb&&!modelReady&&!loading){tty('[OK] Qwen custodian model loading in background (WebGPU, WASM fallback)');lb.click()}};
   if(window.requestIdleCallback)requestIdleCallback(kick,{timeout:4000});else setTimeout(kick,1500);
   /* one automatic retry if the first load fails (network hiccup, worker OOM) */
   setTimeout(()=>{try{const g=$id('gpu');if(!modelReady&&!loading&&g&&g.textContent==='UNAVAILABLE'){tty('[OK] retrying Qwen model load once');kick()}}catch(e){}},25000);
  }
 }catch(e){}
 let modelAnnounced=false;
 setInterval(()=>{try{if(typeof modelReady!=='undefined'&&modelReady&&!modelAnnounced){modelAnnounced=true;tty('[OK] Qwen custodian model ready ('+($id('gpu')?$id('gpu').textContent:'')+') — decisions now model-led')}}catch(e){}},2000);
 tty('[OK] lamp board online · 3 racks × 2×20W · auto-optimize armed');
 tty('[OK] marketplace sim online · 10g units · CA$5 · recoup target CA$'+SETUP_COST.toFixed(2));
}
init();
})();
