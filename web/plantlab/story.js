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
 {id:'harvest',n:'02',title:'First harvest',text:'Something green reached for the light and made it. The first cut is a promise: this room can feed its own future.',unlock:()=>S.harvests>0,choices:[
   {label:'List it on the market',fn:()=>{const m=$id('mktPanel');if(m){m.open=true;m.scrollIntoView({behavior:'smooth'})}return 'The marketplace panel is open. Ten grams at a time, we buy our way out of the red.'}},
   {label:'Keep growing',fn:()=>{S.plants.forEach(p=>{if(!p.dead)p.growth=Math.min(1,p.growth+.02)});return 'Patience. Bigger plants, bigger cuts.'}}
 ]},
 {id:'blackout',n:'03',title:'Blackout',text:'The grid stumbles on the coldest night of the year. The lamps flicker. We decide what the dark costs us.',unlock:()=>S.h>=240,choices:[
   {label:'Ride it out',fn:()=>{S.plants.forEach(p=>{if(!p.dead)p.health=Math.max(5,p.health-5)});if(window.__chainCommit)__chainCommit({kind:'story_choice',chapter:'blackout',choice:'ride_out'});return 'We rode the dark. A little stress, no losses. The chain remembers we held.'}},
   {label:'Backup power',fn:()=>{if(window.__pow)__pow.wh+=120;if(window.__chainCommit)__chainCommit({kind:'story_choice',chapter:'blackout',choice:'backup_power'});return 'Backup power spent: about CA$0.02 of stored light. The herbs never noticed.'}}
 ]},
 {id:'market',n:'04',title:'Neighborhood market',text:'A neighbour paid five dollars for ten grams of window-grown herbs. Sovereignty, it turns out, tastes like basil.',unlock:()=>window.__mkt&&__mkt.sales>0,choices:[
   {label:'Check the books',fn:()=>{const m=$id('mktPanel');if(m){m.open=true;m.scrollIntoView({behavior:'smooth'})}return 'Every sale is on the chain. Count it yourself — that is the point.'}},
   {label:'Grow more',fn:()=>{S.plants.forEach(p=>{if(!p.dead)p.growth=Math.min(1,p.growth+.03)});return 'Demand noted. The racks lean in.'}}
 ]},
 {id:'sovereign',n:'05',title:'Sovereign node',text:'The build is paid for. The treasury holds sats. The greenhouse now buys its own future — no landlord, no meter, no permission.',unlock:()=>window.__econ&&__econ.paybackDay>0,choices:[
   {label:'Open the treasury',fn:()=>{const m=$id('mktPanel');if(m){m.open=true;m.scrollIntoView({behavior:'smooth'})}return 'Fifty percent to Bitcoin, fifty percent to upgrades. The node expands itself.'}},
   {label:'Read the manifesto',fn:()=>{window.open('https://github.com/virtuehearts/ceti-homelab/blob/main/MANIFESTO.md','_blank');return 'Plant something. Sign everything. Own your compute.'}}
 ]}
];
let done={};try{done=JSON.parse(localStorage.getItem('ceti-plantlab-story')||'{}')}catch(e){}
let cur=0;
function unlocked(c){return !c.unlock||c.unlock()}
function renderStory(){
 const el=$id('storyBody');if(!el)return;
 const tabs=$id('storyTabs');tabs.innerHTML='';
 CH.forEach((c,i)=>{
  const b=document.createElement('button');b.style.cssText='font-size:11px;padding:5px 9px';
  b.textContent=c.n+' '+c.title+(done[c.id]?' ✓':'');
  if(!unlocked(c)){b.disabled=true;b.textContent=c.n+' '+c.title+' 🔒'}
  if(i===cur){b.style.background='#8ce7cf';b.style.color='#09251e';b.style.fontWeight='700'}
  b.onclick=()=>{cur=i;renderStory()};
  tabs.appendChild(b);
 });
 const c=CH[cur];
 el.innerHTML='<div style="font:11px ui-monospace,monospace;letter-spacing:.12em;color:#71f5e6">MYA · CUSTODIAN / STORY DIALOGUE</div>'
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
  +'<button id="storyJournal">Journal</button><button id="storyExport">Export journal</button><button id="storyFree">Free play</button></div>'
  +'<div style="font:11px ui-monospace,monospace;color:#8ba6ae;margin-top:8px">OPERATOR OBJECTIVES · grow → harvest → sell → payback → treasury → sovereign node</div></div>';
 const habitat=document.querySelector('.habitat');
 if(habitat)habitat.after(sec);else document.querySelector('main').appendChild(sec);
 $id('storyJournal').onclick=()=>{const l=$id('log');if(l)l.scrollIntoView({behavior:'smooth'})};
 $id('storyExport').onclick=()=>{
  const data={exported:new Date().toISOString(),story:done,chain:window.__chain?__chain.blocks:[],log:($id('log')||{}).textContent||''};
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));a.download='ceti-winter-protocol-journal.json';a.click();
 };
 $id('storyFree').onclick=()=>{sec.style.display='none';if(window.__say)__say('Free play. The story waits whenever you want it back — refresh to reopen the Winter Protocol.')};
 renderStory();
 setInterval(()=>{try{renderStory()}catch(e){}},8000);
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',buildStory);else buildStory();
window.__story={chapters:CH,done:()=>done};
})();
</script>
