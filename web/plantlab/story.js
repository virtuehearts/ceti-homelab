<script>
/* CETI plantlab Winter Protocol story layer — chapters driven by sim state.
   Presentation adopted from the Sovereign Life redesign; all live systems
   (custodian, chain, economy, rack, lamps) stay underneath. */
(function(){
const $id=id=>document.getElementById(id);
const CH=[
 {id:'boot',n:'01',title:'Boot sequence',text:'The city is frozen, the window is cold, and nine little seeds are all we have. Inspect our ESP32 board, then choose how we grow. I will keep the pumps safe.',choices:[
   {label:'Inspect hardware',fn:()=>{const h=$id('hardwarePanel');if(h){h.open=true;h.scrollIntoView({behavior:'smooth'})}if(window.__chainCommit)__chainCommit({kind:'story_choice',chapter:'boot',choice:'inspect_hardware'});return 'Board inspected: ESP32-C3, mux, pumps and lamps all answering. The iron is honest.'}},
   {label:'Resilient garden',fn:()=>{S.plants.forEach(p=>{if(!p.dead)p.health=Math.min(100,p.health+10)});if(window.__chainCommit)__chainCommit({kind:'story_choice',chapter:'boot',choice:'resilient'});return 'Resilient it is: deeper roots, steadier health. We grow to survive the winter first.'}},
   {label:'High-output garden',fn:()=>{S.plants.forEach(p=>{if(!p.dead)p.growth=Math.min(1,p.growth+.04)});if(window.__lampOptimize)__lampOptimize(9000);if(window.__chainCommit)__chainCommit({kind:'story_choice',chapter:'boot',choice:'high_output'});return 'High-output: lamps up, growth pushed. We trade a little power for speed.'}}
 ]},
 {id:'harvest',n:'02',title:'First harvest',hint:'Harvest any ready herb — ready plants wear a gold ring in the 3D view, and Mya will prompt you with a green button.',text:'Something green reached for the light and made it. The first cut is a promise: this room can feed its own future.',unlock:()=>S.harvests>0,choices:[
   {label:'List it on the market',fn:()=>{const m=$id('mktPanel');if(m){m.open=true;m.scrollIntoView({behavior:'smooth'})}return 'The marketplace panel is open. Ten grams at a time, we buy our way out of the red.'}},
   {label:'Keep growing',fn:()=>{S.plants.forEach(p=>{if(!p.dead)p.growth=Math.min(1,p.growth+.02)});return 'Patience. Bigger plants, bigger cuts.'}}
 ]},
 {id:'blackout',n:'03',title:'Blackout',hint:'Survive to Day 10. Keep the reservoir filled and the lamps on AUTO.',text:'The grid stumbles on the coldest night of the year. The lamps flicker. We decide what the dark costs us.',unlock:()=>S.h>=240,choices:[
   {label:'Ride it out',fn:()=>{S.plants.forEach(p=>{if(!p.dead)p.health=Math.max(5,p.health-5)});if(window.__chainCommit)__chainCommit({kind:'story_choice',chapter:'blackout',choice:'ride_out'});return 'We rode the dark. A little stress, no losses. The chain remembers we held.'}},
   {label:'Backup power',fn:()=>{if(window.__pow)__pow.wh+=120;if(window.__chainCommit)__chainCommit({kind:'story_choice',chapter:'blackout',choice:'backup_power'});return 'Backup power spent: about CA$0.02 of stored light. The herbs never noticed.'}}
 ]},
 {id:'market',n:'04',title:'Neighborhood market',hint:'Sell 10g of herbs: harvest until you hold 10g of one herb, then list it in the Marketplace panel (or tap the café counter).',text:'A neighbour paid five dollars for ten grams of window-grown herbs. Sovereignty, it turns out, tastes like basil.',unlock:()=>window.__mkt&&__mkt.sales>0,choices:[
   {label:'Check the books',fn:()=>{const m=$id('mktPanel');if(m){m.open=true;m.scrollIntoView({behavior:'smooth'})}return 'Every sale is on the chain. Count it yourself — that is the point.'}},
   {label:'Grow more',fn:()=>{S.plants.forEach(p=>{if(!p.dead)p.growth=Math.min(1,p.growth+.03)});return 'Demand noted. The racks lean in.'}}
 ]},
 {id:'sovereign',n:'05',title:'Sovereign node',hint:'Reach payback: sell about CA$185 of herbs. Buy upgrades from the upgrade fund to grow faster.',text:'The build is paid for. The treasury holds sats. The greenhouse now buys its own future — no landlord, no meter, no permission.',unlock:()=>window.__econ&&__econ.paybackDay>0,choices:[
   {label:'Open the treasury',fn:()=>{const m=$id('mktPanel');if(m){m.open=true;m.scrollIntoView({behavior:'smooth'})}return 'Fifty percent to Bitcoin, fifty percent to upgrades. The node expands itself.'}},
   {label:'Read the manifesto',fn:()=>{window.open('https://github.com/virtuehearts/ceti-homelab/blob/main/MANIFESTO.md','_blank');return 'Plant something. Sign everything. Own your compute.'}}
 ]}
];
let done={};try{done=JSON.parse(localStorage.getItem('ceti-plantlab-story')||'{}')}catch(e){}
let cur=0;
function unlocked(c){return !c.unlock||c.unlock()}
function nextStep(){
 if(!localStorage.getItem('ceti-plantlab-sysop'))return 'NEXT STEP · Set your sysop name first — tap Mya’s green “Set sysop name” button and type any word of 2 to 8 letters.';
 const ready=S.plants.map((p,i)=>({p,i})).filter(x=>!x.p.dead&&x.p.growth>=.73&&x.p.health>=40);
 if(S.tank<800)return 'NEXT STEP · Refill the reservoir — Mya has a green refill button ready.';
 if(ready.length)return 'NEXT STEP · Harvest '+ready[0].p.name+' — it is ready (gold ring in the 3D view, or use Mya’s green button).';
 const inv=S.inventory.map((g,i)=>({g,i})).filter(x=>x.g>=10);
 const listed=window.__mkt?__mkt.listings.length:0;
 if(inv.length&&!listed)return 'NEXT STEP · List 10g of '+S.plants[inv[0].i].name+' in the Marketplace panel — a buyer pays CA$5.';
 const mk=window.__market?window.__market():null;
 if(mk&&mk.buyersToday===0&&mk.price>4)return 'NEXT STEP · Demand is quiet today (no buyers expected). A price cut in the Marketplace social section, or a small ad budget, can wake it up.';
 if(mk&&window.__mkt&&window.__mkt.sales>0&&mk.adWeekly===0&&!mk.manageAds)return 'NEXT STEP · Sales are flowing with no ads. Try a CA$5–10/week ad budget in the Marketplace social section — or switch on Mya manages ad budget and let the custodian reinvest earnings.';
 if(mk&&mk.reputation<45)return 'NEXT STEP · Reputation is low ('+mk.reputation+'/100) — buyers trust healthy herbs. Keep moisture and light in range and harvest at peak health to rebuild it.';
 if(listed)return 'NEXT STEP · A listing is live. Buyers arrive based on followers, reputation, ads, price, and weather — keep the plants thriving meanwhile.';
 if(window.__econ&&__econ.paybackDay>0&&!__econ.split)return 'NEXT STEP · Payback reached. Accept Mya’s proposal to store 50% of earnings in Bitcoin.';
 if(window.__econ&&__econ.fund>=25)return 'NEXT STEP · The upgrade fund holds CA$'+Math.floor(__econ.fund)+' — buy an upgrade in the Marketplace panel to grow faster.';
 const next=CH.find(c=>!done[c.id]&&!unlocked(c));
 if(next)return 'NEXT STEP · '+next.hint;
 const open=CH.find(c=>!done[c.id]&&unlocked(c));
 if(open)return 'NEXT STEP · Chapter '+open.n+' “'+open.title+'” is open — pick a choice above.';
 if(CH.every(c=>done[c.id]))return 'NEXT STEP · All chapters complete. Keep growing: sell, upgrade, expand the treasury — the node is yours.';
 return 'NEXT STEP · Keep the greenhouse thriving — the next chapter opens when its moment arrives.';
}

const GUIDE={
 name:{clip:'greeting',line:'Before we begin, sysop — tap my message and set your name in the terminal.'},
 refill:{clip:'refill',line:'The reservoir is running low. Tap the green refill button when you are ready.'},
 harvest:{clip:'guide_harvest',line:'A herb is ready. Tap the green harvest button and I will pick it at peak health.'},
 sell:{clip:'guide_sell',line:'We have herbs in storage. List ten grams in the marketplace and a buyer will come.'},
 quiet:{clip:'guide_quiet',line:'Demand is quiet today. A small price cut, or a little ad budget, can wake it up.'},
 ads:{clip:'guide_ads',line:'Sales are flowing. A small weekly ad budget would grow our following even faster.'},
 reputation:{clip:'guide_reputation',line:'Our reputation needs care. Healthy plants and peak harvests will bring buyers back.'},
 listing:{clip:'guide_listing',line:'A listing is live. Buyers arrive with followers, reputation, and good weather. Keep the racks thriving.'},
 payback:{clip:'guide_payback',line:'We have paid back the build cost. Accept my proposal and half our earnings go to Bitcoin.'},
 upgrade:{clip:'guide_upgrade',line:'The upgrade fund is ready. Choose an upgrade and the greenhouse grows stronger.'},
 chapter:{clip:'guide_chapter',line:'A new chapter is open. Pick a choice in the Winter Protocol panel and we move forward together.'},
 complete:{clip:'guide_complete',line:'All chapters complete. The node is yours, sysop. Keep growing, selling, and expanding the treasury.'}
};
window.__guideLog=[];
let _guideKey='',_guideAt=0;
function guideKey(){
 try{
  if(!localStorage.getItem('ceti-plantlab-sysop'))return 'name';
  if(S.tank<800)return 'refill';
  const ready=S.plants.findIndex(pl=>pl.alive&&pl.growth>=.73&&pl.health>=40);
  if(ready>=0)return 'harvest';
  const inv=S.plants.map((pl,i)=>({i,g:pl.stored||0})).filter(x=>x.g>=10);
  const listed=window.__mkt&&__mkt.listings&&__mkt.listings.length>0;
  if(inv.length&&!listed)return 'sell';
  const mk=window.__market?window.__market():null;
  if(mk&&mk.buyersToday===0&&mk.price>4)return 'quiet';
  if(mk&&window.__mkt&&__mkt.sales>0&&mk.adWeekly===0&&!mk.manageAds)return 'ads';
  if(mk&&mk.reputation<45)return 'reputation';
  if(listed)return 'listing';
  if(window.__econ&&__econ.paybackDay>0&&!__econ.split)return 'payback';
  if(window.__econ&&__econ.fund>=25)return 'upgrade';
  const open=CH.find(c=>!done[c.id]&&unlocked(c));
  if(open)return 'chapter';
  return 'complete';
 }catch(e){return ''}
}
function maybeGuide(){
 const k=guideKey();if(!k)return;
 const now=Date.now();
 if(k===_guideKey)return;
 if(now-_guideAt<25000)return;
 _guideKey=k;_guideAt=now;
 const g=GUIDE[k];if(!g)return;
 window.__guideLog.push({key:k,clip:g.clip,at:now});
 if(window.__say)__say(g.line);
 if(window.__playLine)__playLine(g.clip);
}
let announced={};
function checkUnlocks(){
 CH.forEach((c,i)=>{if(unlocked(c)&&!announced[c.id]){announced[c.id]=true;
  if(i>0&&!done[c.id]){cur=i;if(window.__say)__say('Chapter '+c.n+' unlocked: '+c.title+'. '+c.text);if(window.__playLine)__playLine('chapter'+parseInt(c.n,10));window.__guideLog.push({key:'chapter'+parseInt(c.n,10),clip:'chapter'+parseInt(c.n,10),at:Date.now()});
   if(window.__chainCommit)__chainCommit({kind:'story_unlock',chapter:c.id});}}});
}
function renderStory(){
 const el=$id('storyBody');if(!el)return;
 try{maybeGuide()}catch(e){}
 const tabs=$id('storyTabs');tabs.innerHTML='';
 CH.forEach((c,i)=>{
  const b=document.createElement('button');b.style.cssText='font-size:11px;padding:5px 9px';
  b.textContent=c.n+' '+c.title+(done[c.id]?' ✓':'');
  if(!unlocked(c)){b.disabled=true;b.textContent=c.n+' '+c.title+' 🔒';b.title=c.hint||''}
  if(i===cur){b.style.background='#8ce7cf';b.style.color='#09251e';b.style.fontWeight='700'}
  b.onclick=()=>{cur=i;renderStory()};
  tabs.appendChild(b);
 });
 const c=CH[cur];
 el.innerHTML='<div style="font:11px ui-monospace,monospace;letter-spacing:.12em;color:#71f5e6">MYA · CUSTODIAN / STORY DIALOGUE</div>'
  +'<div id="storyNext" style="margin:8px 0;padding:8px 10px;border:1px solid #2f6b3a;border-radius:6px;background:#0d2013;color:#a7e77b;font-size:13px;line-height:1.45">'+nextStep()+'</div>'
  +'<p style="margin:8px 0 10px;line-height:1.55">'+c.text+'</p><div id="storyChoices" style="display:flex;gap:8px;flex-wrap:wrap"></div>'
  +'<div id="storyResult" style="margin-top:8px;color:#a7e77b;font-size:13px"></div>';
 const ch=$id('storyChoices');
 c.choices.forEach(choice=>{
  const b=document.createElement('button');b.textContent=choice.label;
  b.onclick=()=>{let r='';try{r=choice.fn()||''}catch(e){}
   done[c.id]=true;try{localStorage.setItem('ceti-plantlab-story',JSON.stringify(done))}catch(e){}
   $id('storyResult').textContent=r;
   if(window.__say)__say(r);
   if(window.__chainCommit)__chainCommit({kind:'story_chapter',chapter:c.id});
   setTimeout(renderStory,600);};
  ch.appendChild(b);
 });
 const nxt=document.createElement('button');nxt.textContent='Next chapter →';
 const ni=CH.findIndex((x,i)=>i>cur&&unlocked(x));
 nxt.disabled=ni<0;nxt.onclick=()=>{if(ni>=0){cur=ni;renderStory()}};
 ch.appendChild(nxt);
}
function buildStory(){
 const sec=document.createElement('section');sec.className='panel wide';sec.id='storyPanel';sec.style.gridColumn='1/-1';
 sec.innerHTML='<div class="panelhead"><div><div class="eyebrow">CETI / Story mode · Winter Protocol</div><h2 id="storyTitle">Winter Protocol</h2></div></div>'
  +'<div style="padding:12px 14px"><div id="storyTabs" style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px"></div>'
  +'<div id="storyBody"></div>'
  +'<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px">'
  +'<button id="storyJournal">Journal</button><button id="storyExport">Export journal</button></div>'
  +'<div style="font:11px ui-monospace,monospace;color:#8ba6ae;margin-top:8px">OPERATOR OBJECTIVES · grow → harvest → sell → payback → treasury → sovereign node</div></div>';
 const habitat=document.querySelector('.habitat');
 if(habitat)habitat.after(sec);else document.querySelector('main').appendChild(sec);
 $id('storyJournal').onclick=()=>{const l=$id('log');if(l)l.scrollIntoView({behavior:'smooth'})};
 $id('storyExport').onclick=()=>{
  const data={exported:new Date().toISOString(),story:done,chain:window.__chain?{checkpoint:__chain.base,height:__chain.height(),blocks:__chain.blocks}:null,log:($id('log')||{}).textContent||''};
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));a.download='ceti-winter-protocol-journal.json';a.click();
 };
 renderStory();
 setInterval(()=>{try{checkUnlocks();renderStory()}catch(e){}},4000);
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',buildStory);else buildStory();
window.__story={chapters:CH,done:()=>done};
window.__storyUnlocked=()=>CH.filter(unlocked).map(c=>c.id);
window.__storyChoose=(cid,idx)=>{const c=CH.find(x=>x.id===cid);if(!c||done[cid])return '';let r='';try{r=c.choices[idx].fn()||''}catch(e){}done[cid]=true;try{localStorage.setItem('ceti-plantlab-story',JSON.stringify(done))}catch(e){}if(window.__chainCommit)__chainCommit({kind:'story_chapter',chapter:cid});renderStory();return r};
window.__storyReset=()=>{done={};cur=0;try{localStorage.setItem('ceti-plantlab-story','{}')}catch(e){}renderStory()};
/* new-run guard: a fresh sim (no harvests, early hours) must not inherit a finished story */
try{if(S.harvests===0&&S.h<48&&CH.some(c=>c.id!=='boot'&&done[c.id]&&!unlocked(c))){done={};cur=0;localStorage.setItem('ceti-plantlab-story','{}');window.__storyNewRun=true;renderStory()}}catch(e){}
/* sim reset restarts the story too */
if(window.reset&&!window.__storyResetWrapped){window.__storyResetWrapped=true;const _r=window.reset;window.reset=function(){_r();window.__storyReset()}}
})();
</script>
