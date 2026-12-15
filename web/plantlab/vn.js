<script>
/* CETI plantlab visual-novel storyteller — Mya narrates on screen, RenPy style.
   Dialogue box over the habitat: portrait, name plate, typewriter text,
   tap to advance, VN choice buttons for story chapters. Narration comes
   from the local Qwen model when it is loaded; templated storyteller lines
   carry the scenes when it is not. */
(function(){
 if(window.__vn)return;
 const $=id=>document.getElementById(id);
 let box=null,textEl=null,choiceEl=null,nameEl=null,nextEl=null;
 let queue=[],cur=null,typeTimer=null,typed=0,fullText='',autoTimer=null;
 let snoozeUntil=0,lastBeat=0,lastDay=-1,lastWx='',lastSales=0,lastHarvests=0,narrating=false;
 const seenUnlock={};
 function build(){
  const wrap=document.querySelector('.habitatWrap');if(!wrap)return false;
  box=document.createElement('div');box.id='vnBox';
  box.style.cssText='position:absolute;left:10px;right:10px;bottom:10px;z-index:40;display:none;gap:12px;align-items:flex-end;background:rgba(3,12,16,.92);border:1px solid #2f6b3a;border-radius:12px;padding:12px 14px;box-shadow:0 10px 30px rgba(0,0,0,.55);cursor:pointer';
  box.innerHTML='<div id="vnPortrait" style="flex:0 0 84px"><img alt="Mya" style="width:84px;height:84px;border-radius:10px;border:2px solid #39ff14;object-fit:cover;display:block"></div>'
   +'<div style="flex:1;min-width:0">'
   +'<div id="vnName" style="font:700 11px ui-monospace,monospace;letter-spacing:.14em;color:#39ff14;margin-bottom:5px">MYA</div>'
   +'<div id="vnText" style="font-size:15px;line-height:1.5;color:#e8f6f0;min-height:44px"></div>'
   +'<div id="vnChoices" style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px"></div>'
   +'<div id="vnActions" style="margin-top:6px"></div>'
   +'<div id="vnNext" style="text-align:right;color:#71f5e6;font-size:12px;opacity:0">▼ tap</div>'
   +'</div>'
   +'<button id="vnClose" aria-label="Close dialogue" style="position:absolute;top:6px;right:8px;background:none;border:none;color:#8ba6ae;font-size:14px;cursor:pointer">✕</button>';
  wrap.appendChild(box);
  const bi=document.querySelector('#myaBubble img');if(bi)box.querySelector('img').src=bi.src;
  const act=$('myaAction');if(act)$('vnActions').appendChild(act);
  const bub=$('myaBubble');if(bub)bub.style.display='none';
  textEl=$('vnText');choiceEl=$('vnChoices');nameEl=$('vnName');nextEl=$('vnNext');
  box.addEventListener('pointerdown',e=>{if(e.target.closest('button'))return;advance()});
  $('vnClose').addEventListener('click',e=>{e.stopPropagation();snoozeUntil=Date.now()+60000;hide()});
  return true;
 }
 function show(){if(box)box.style.display='flex'}
 function hide(){if(box)box.style.display='none';clearTimeout(autoTimer)}
 function typeLine(t){
  fullText=t;typed=0;textEl.textContent='';nextEl.style.opacity=0;
  clearInterval(typeTimer);
  typeTimer=setInterval(()=>{typed++;textEl.textContent=fullText.slice(0,typed);if(typed>=fullText.length){clearInterval(typeTimer);nextEl.style.opacity=.9}},16);
 }
 function renderChoices(){
  choiceEl.innerHTML='';
  if(!cur||!cur.choices||cur._i<cur.lines.length-1)return;
  cur.choices.forEach((ch,i)=>{
   const b=document.createElement('button');b.textContent=ch.label;
   b.style.cssText='background:#0d2013;border:1px solid #39ff14;color:#a7e77b;border-radius:8px;padding:8px 12px;font-size:13px;cursor:pointer';
   b.onclick=e=>{e.stopPropagation();const r=ch.run?ch.run():'';cur=null;choiceEl.innerHTML='';if(r)push({lines:[r],story:true});else next()}; 
   choiceEl.appendChild(b);
  });
 }
 function startScene(sc){
  cur=sc;show();nameEl.textContent=sc.name||'MYA';
  sc._i=0;typeLine(sc.lines[0]||'');renderChoices();
  clearTimeout(autoTimer);
  if(!sc.story&&!sc.choices)autoTimer=setTimeout(()=>{next()},10000);
 }
 function next(){
  if(cur&&cur._i<cur.lines.length-1){cur._i++;typeLine(cur.lines[cur._i]);renderChoices();return}
  cur=null;choiceEl.innerHTML='';
  if(queue.length)startScene(queue.shift());else hide();
 }
 function advance(){
  if(typed<fullText.length){clearInterval(typeTimer);typed=fullText.length;textEl.textContent=fullText;nextEl.style.opacity=.9;return}
  if(cur&&cur.choices&&cur._i>=cur.lines.length-1)return;
  next();
 }
 function push(sc){
  if(Date.now()<snoozeUntil&&!sc.story)return;
  if(cur){if(sc.story&&!cur.story)queue.unshift(sc);else queue.push(sc)}else startScene(sc);
 }
 function vnSay(text,opts){opts=opts||{};push({lines:[text],story:!!opts.story,name:opts.name})}
 /* ---- narration: Qwen when ready, storyteller templates otherwise ---- */
 function stateLine(){
  const day=Math.floor(S.h/24)+1;const alive=S.plants.filter(p=>!p.dead);
  const best=alive.slice().sort((a,b)=>b.growth-a.growth)[0];
  const wx=window.WX?WX.summary():'';
  return {day,best,wx,alive:alive.length};
 }
 const TEMPLATES=[
  s=>'Day '+s.day+'. The window frosts at the edges, but inside the racks the light is warm and the herbs are listening.',
  s=>s.best?('Look at '+s.best.name+' — '+Math.round(s.best.growth*100)+'% grown and holding '+Math.round(s.best.health)+'% health. The winter has not beaten us yet.'):'The racks are quiet. We water, we wait, we watch the light.',
  s=>'Outside: '+s.wx+'. Inside, the pumps keep their small promises, one measured drink at a time.',
  s=>'Nine herbs, three racks, one reservoir. This is how a node learns to feed itself.',
  s=>'Every action we take is sealed on the chain, sysop. Nothing here is forgotten, and nothing is faked.'
 ];
 async function narrate(moment){
  if(narrating)return;narrating=true;
  const s=stateLine();
  let line=null;
  if(window.__modelReady&&window.__modelReady()&&window.__infer){
   try{
    const prompt='You are Mya, the storyteller-custodian of a small Toronto winter herb greenhouse run with a sysop. Narrate this moment in 1-2 warm sentences, present tense, plain words, no JSON, no lists. Moment: '+moment+'. Facts: day '+s.day+', weather '+s.wx+', '+(s.best?('strongest herb '+s.best.name+' at '+Math.round(s.best.growth*100)+'% growth, '+Math.round(s.best.health)+'% health'):'no herbs growing yet')+', reservoir '+Math.round(S.tank)+' mL.';
    const out=await window.__infer(prompt,90);
    const clean=String(out||'').replace(/[{}\[\]"`*]/g,'').replace(/\s+/g,' ').trim();
    if(clean.length>12&&clean.length<300&&!/json/i.test(clean))line=clean;
   }catch(e){}
  }
  if(!line)line=TEMPLATES[Math.floor(Math.random()*TEMPLATES.length)](s);
  narrating=false;
  vnSay(line);
  if(window.__chainCommit)__chainCommit({kind:'vn_narration',moment:moment,line:line.slice(0,160),qwen:!!(window.__modelReady&&window.__modelReady())});
 }
 /* ---- story scenes ---- */
 function chapterScene(c){
  const lines=['Chapter '+c.n+' — '+c.title+'.',c.text];
  push({lines:lines,story:true,name:'MYA · CHAPTER '+c.n,choices:c.choices.map((ch,i)=>({label:ch.label,run:()=>{const r=window.__storyChoose?__storyChoose(c.id,i):'';return r}}))});
  if(window.__playLine)__playLine('chapter'+parseInt(c.n,10));
 }
 function pollUnlocks(){
  if(!window.__story)return;
  const un=window.__storyUnlocked?__storyUnlocked():[];
  un.forEach(id=>{
   if(seenUnlock[id])return;seenUnlock[id]=true;
   const c=__story.chapters.find(x=>x.id===id);
   const d=__story.done();
   if(c&&!d[id]&&id!=='boot')chapterScene(c);
  });
 }
 /* ---- beats ---- */
 function beat(){
  const now=Date.now();
  const day=Math.floor(S.h/24)+1;
  if(day!==lastDay){const first=lastDay<0;lastDay=day;if(!first&&now-lastBeat>60000){lastBeat=now;narrate('a new day begins in the greenhouse');return}}
  const wx=window.WX?WX.type:'';
  if(wx&&lastWx&&wx!==lastWx&&now-lastBeat>90000){lastBeat=now;narrate('the weather outside the window changes');lastWx=wx;return}
  lastWx=wx;
  const sales=window.__mkt?__mkt.sales:0;
  if(sales>lastSales){lastSales=sales;if(now-lastBeat>60000){lastBeat=now;narrate('an herb sale just completed at the market');return}}
  if(S.harvests>lastHarvests){lastHarvests=S.harvests;if(now-lastBeat>60000){lastBeat=now;narrate('a harvest was just gathered');return}}
  if(now-lastBeat>150000){lastBeat=now;narrate('a quiet moment in the greenhouse')}
 }
 function init(){
  if(!build())return;
  /* route custodian speech into the VN box */
  const origSay=window.__say;
  if(origSay&&!window.__sayVnWrapped){window.__sayVnWrapped=true;window.__say=function(t,force){try{origSay(t,force)}catch(e){} if(t)vnSay(String(t))}}
  if(window.__storyNewRun)vnSay('A new winter begins, sysop. The chain remembers our last garden, but these seeds are young again — Chapter 01 is open.',{story:true});
  /* mark already-unlocked chapters as seen so only fresh unlocks scene */
  if(window.__storyUnlocked)__storyUnlocked().forEach(id=>seenUnlock[id]=true);
  lastBeat=Date.now();setInterval(()=>{try{pollUnlocks();beat()}catch(e){}},5000);
  window.__vn={say:vnSay,scene:push,narrate:narrate,queue:()=>queue.length,cur:()=>cur?cur.lines[cur._i]:null};
 }
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>setTimeout(init,600));else setTimeout(init,600);
})();
</script>
