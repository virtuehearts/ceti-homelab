/* CETI plantlab sound-engine rack: VST-style view of the analog synth +
   EMU8000 (AWE32) sample-synthesis emulation with 8 MB simulated RAM.
   EMU8000 model follows the awebridge design: 32 voices, per-voice resonant
   lowpass, DAHDSR-style envelopes, LFOs, reverb/chorus sends, voice stealing.
   Samples are generated in-browser (original wavetables/FM renders) and
   accounted against the 8 MB RAM budget. */
(function(){
'use strict';
const $id=id=>document.getElementById(id);
const mf=m=>440*Math.pow(2,(m-69)/12);
const NOTE_NAMES=['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'];
const noteName=m=>NOTE_NAMES[m%12]+(Math.floor(m/12)-1);
const CHORD_NAMES=['Am9','Fmaj7','Cmaj9','Em7'];
const RACK={mode:'layered',preset:'piano',ready:false,voices:[],ramBytes:0,samples:{},chordIdx:0,lastNotes:[],steals:0,notesPlayed:0,
 fx:{reverb:.35,chorus:.28,echoFb:.42,echoBpm:90,master:.55}};
try{const saved=JSON.parse(localStorage.getItem('ceti-rack-fx')||'null');if(saved)Object.assign(RACK.fx,saved)}catch(e){}
function applyFx(){
 const M=window.__MUSIC;if(!M||!M.fx)return;
 M.fx.wet.gain.value=RACK.fx.reverb;
 M.fx.chWet.gain.value=RACK.fx.chorus;
 M.fx.fb.gain.value=RACK.fx.echoFb;
 M.fx.dly.delayTime.value=60/RACK.fx.echoBpm*.75; /* dotted-eighth echo */
 if(RACK.mode!=='emu')M.master.gain.value=RACK.fx.master;
 try{localStorage.setItem('ceti-rack-fx',JSON.stringify(RACK.fx))}catch(e){}
}
window.__rack=RACK;

/* ---------- sample bank (simulated EMU8000 RAM) ---------- */
function makeBuffer(ctx,seconds,fn){
 const sr=ctx.sampleRate,len=Math.floor(sr*seconds),buf=ctx.createBuffer(1,len,sr),d=buf.getChannelData(0);
 fn(d,sr,len);
 RACK.ramBytes+=len*4; /* float32 PCM accounting */
 return buf;
}
function crossfadeLoop(d,len,fade){
 for(let i=0;i<fade;i++){const a=i/fade;d[i]=d[i]*a+d[len-fade+i]*(1-a)}
}
function buildSamples(ctx){
 const sr=ctx.sampleRate;
 /* ROM-style wavetables (counted as 1 MB ROM, not RAM) */
 RACK.samples.saw={buf:makeBuffer(ctx,1,(d,sr,len)=>{const f=110;for(let i=0;i<len;i++){let v=0;for(let k=1;k<=24;k++)v+=Math.sin(2*Math.PI*f*k*i/sr)/k;d[i]=v*.5}crossfadeLoop(d,len,2048)}),root:45,loop:true,loopStart:0,loopEnd:1};
 RACK.samples.square={buf:makeBuffer(ctx,1,(d,sr,len)=>{const f=110;for(let i=0;i<len;i++){let v=0;for(let k=1;k<=15;k+=2)v+=Math.sin(2*Math.PI*f*k*i/sr)/k;d[i]=v*.55}crossfadeLoop(d,len,2048)}),root:45,loop:true,loopStart:0,loopEnd:1};
 RACK.samples.choir={buf:makeBuffer(ctx,1.5,(d,sr,len)=>{const f=130.81;const form=[500,1000,2500];for(let i=0;i<len;i++){let v=0;for(let k=1;k<=28;k++){const fr=f*k;let w=1/k;form.forEach(F=>{w+=Math.exp(-Math.pow((fr-F)/220,2))*.5});v+=Math.sin(2*Math.PI*fr*i/sr)*w}d[i]=v*.3}crossfadeLoop(d,len,4096)}),root:48,loop:true,loopStart:0,loopEnd:1.5};
 RACK.samples.strings={buf:makeBuffer(ctx,2,(d,sr,len)=>{const f=220;for(let i=0;i<len;i++){let v=0;[-4,0,4].forEach(det=>{const ff=f*Math.pow(2,det/1200);for(let k=1;k<=16;k++)v+=Math.sin(2*Math.PI*ff*k*i/sr)/k});d[i]=v*.22*(0.85+0.15*Math.sin(2*Math.PI*.3*i/sr))}crossfadeLoop(d,len,8192)}),root:57,loop:true,loopStart:0,loopEnd:2};
 RACK.samples.ep={buf:makeBuffer(ctx,3,(d,sr,len)=>{const fc=261.63,fm=fc*3.01;for(let i=0;i<len;i++){const t=i/sr;const idx=4.2*Math.exp(-t*2.2);const env=Math.exp(-t*1.1);d[i]=Math.sin(2*Math.PI*fc*t+idx*Math.sin(2*Math.PI*fm*t))*env*.8+Math.sin(2*Math.PI*fc*2*t)*Math.exp(-t*2.6)*.15}}),root:60,loop:false};
 RACK.samples.bass={buf:makeBuffer(ctx,.5,(d,sr,len)=>{const f=55;for(let i=0;i<len;i++){d[i]=(Math.sin(2*Math.PI*f*i/sr)*.8+Math.sin(2*Math.PI*f*2*i/sr)*.25)*.8}crossfadeLoop(d,len,1024)}),root:33,loop:true,loopStart:0,loopEnd:.5};
 const mf2=m=>440*Math.pow(2,(m-69)/12);
 [45,57,69].forEach(root=>{RACK.samples['piano'+root]={buf:makeBuffer(ctx,2.5,(d,sr,len)=>{const f=mf2(root);for(let i=0;i<len;i++){const t=i/sr;d[i]=(Math.sin(2*Math.PI*f*t)*.65+Math.sin(2*Math.PI*f*2*t)*.24+Math.sin(2*Math.PI*f*3.01*t)*.09)*Math.exp(-t*1.5)+(Math.random()*2-1)*.05*Math.exp(-t*38)}}),root,loop:false}});
 RACK.samples.strings45={buf:makeBuffer(ctx,3,(d,sr,len)=>{const f=110;for(let i=0;i<len;i++){let v=0;[-5,0,5].forEach(det=>{const ff=f*Math.pow(2,det/1200);for(let k=1;k<=18;k++)v+=Math.sin(2*Math.PI*ff*k*i/sr)/k});d[i]=v*.2*(0.85+0.15*Math.sin(2*Math.PI*.25*i/sr))}crossfadeLoop(d,len,8192)}),root:45,loop:true,loopStart:0,loopEnd:3};
 RACK.samples.choir60={buf:makeBuffer(ctx,2,(d,sr,len)=>{const f=261.63;const form=[600,1150,2700];for(let i=0;i<len;i++){let v=0;for(let k=1;k<=24;k++){const fr=f*k;let w=1/k;form.forEach(F=>{w+=Math.exp(-Math.pow((fr-F)/240,2))*.5});v+=Math.sin(2*Math.PI*fr*i/sr)*w}d[i]=v*.28}crossfadeLoop(d,len,4096)}),root:60,loop:true,loopStart:0,loopEnd:2};
 RACK.samples.bell={buf:makeBuffer(ctx,3,(d,sr,len)=>{const f=261.63;for(let i=0;i<len;i++){const t=i/sr;d[i]=(Math.sin(2*Math.PI*f*t)+Math.sin(2*Math.PI*f*2.76*t)*.4+Math.sin(2*Math.PI*f*5.4*t)*.15)*Math.exp(-t*1.05)*.55}}),root:60,loop:false};
 RACK.samples.pluck={buf:makeBuffer(ctx,1.5,(d,sr,len)=>{const f=164.81;for(let i=0;i<len;i++){const t=i/sr;d[i]=(Math.sin(2*Math.PI*f*t)+Math.sin(2*Math.PI*f*2*t)*.5+Math.sin(2*Math.PI*f*3*t)*.2)*Math.exp(-t*3)*.75}}),root:52,loop:false};
 RACK.samples.brass={buf:makeBuffer(ctx,2,(d,sr,len)=>{const f=116.54;for(let i=0;i<len;i++){let v=0;for(let k=1;k<=20;k++)v+=Math.sin(2*Math.PI*f*k*i/sr)/k;d[i]=v*.4*Math.min(1,i/sr*5)}crossfadeLoop(d,len,4096)}),root:46,loop:true,loopStart:0,loopEnd:2};
 RACK.samples.organ={buf:makeBuffer(ctx,2,(d,sr,len)=>{const f=130.81;for(let i=0;i<len;i++){d[i]=(Math.sin(2*Math.PI*f*i/sr)+Math.sin(2*Math.PI*f*2*i/sr)*.6+Math.sin(2*Math.PI*f*3*i/sr)*.3+Math.sin(2*Math.PI*f*4*i/sr)*.15)*.35}crossfadeLoop(d,len,4096)}),root:48,loop:true,loopStart:0,loopEnd:2};
 RACK.samples.harp={buf:makeBuffer(ctx,2,(d,sr,len)=>{const f=196;for(let i=0;i<len;i++){const t=i/sr;d[i]=(Math.sin(2*Math.PI*f*t)+Math.sin(2*Math.PI*f*2*t)*.35)*Math.exp(-t*2.1)*.7}}),root:55,loop:false};
 RACK.romBytes=1024*1024;
}
const PRESETS={
 piano:{name:'Grand Piano',sample:'piano',attack:.003,decay:2,sustain:.1,release:.5,cutoff:5200,q:.5,lfoRate:0,lfoDepth:0,rev:.4,dly:.45},
 bell:{name:'Bell',sample:'bell',attack:.002,decay:2.4,sustain:.06,release:.6,cutoff:6000,q:.4,lfoRate:0,lfoDepth:0,rev:.5,dly:.4},
 ep:{name:'Electric Piano',sample:'ep',attack:.004,decay:1.4,sustain:.22,release:.9,cutoff:3800,q:.7,lfoRate:0,lfoDepth:0,rev:.5,dly:.4},
 strings:{name:'String Ensemble',sample:'strings',attack:1.1,decay:.6,sustain:.75,release:2.2,cutoff:2400,q:.8,lfoRate:.35,lfoDepth:180,rev:.45,dly:.15},
 choir:{name:'Choir Aah',sample:'choir',attack:.7,decay:.5,sustain:.8,release:1.8,cutoff:1800,q:1,lfoRate:.25,lfoDepth:120,rev:.55,dly:.2},
 pad:{name:'Warm Pad',sample:'saw',attack:1.8,decay:.8,sustain:.7,release:2.6,cutoff:1100,q:1.2,lfoRate:.12,lfoDepth:260,rev:.5,dly:.25},
 bass:{name:'Sub Bass',sample:'bass',attack:.01,decay:.3,sustain:.85,release:.5,cutoff:700,q:.6,lfoRate:0,lfoDepth:0,rev:.08,dly:0},
 harp:{name:'Harp',sample:'harp',attack:.002,decay:1.6,sustain:.08,release:.8,cutoff:5200,q:.5,lfoRate:0,lfoDepth:0,rev:.5,dly:.45},
 pluck:{name:'Pluck',sample:'pluck',attack:.002,decay:1.1,sustain:.05,release:.4,cutoff:4200,q:.6,lfoRate:0,lfoDepth:0,rev:.35,dly:.4},
 organ:{name:'Organ',sample:'organ',attack:.35,decay:.4,sustain:.85,release:1.6,cutoff:2600,q:.7,lfoRate:.18,lfoDepth:60,rev:.55,dly:.15},
 brass:{name:'Brass',sample:'brass',attack:.08,decay:.5,sustain:.7,release:1.2,cutoff:2000,q:.8,lfoRate:.25,lfoDepth:80,rev:.4,dly:.15}
};
const PAD_PRESET={strings:'strings',choir:'choir',pad:'pad',ep:'pad',piano:'pad',bell:'pad',organ:'organ',harp:'pad',pluck:'pad',brass:'pad',bass:'pad'};

/* ---------- EMU8000 voice pool ---------- */
function initVoices(ctx){
 const M=window.__MUSIC;
 RACK.out=ctx.createGain();RACK.out.gain.value=.8;RACK.out.connect(M.master);
 RACK.revSend=ctx.createGain();RACK.revSend.connect(M.verbIn);
 RACK.dlySend=ctx.createGain();RACK.dlySend.connect(M.delayIn);
 for(let i=0;i<32;i++)RACK.voices.push({idx:i,active:false,note:-1,started:0,src:null,gain:null,preset:null});
}
const VOICE_CAP=24; /* polyphony cap: fewer simultaneous nodes = smoother audio on phones */
function allocVoice(){
 const active=RACK.voices.filter(v=>v.active);
 if(active.length>=VOICE_CAP){const v=active.reduce((a,b)=>a.started<b.started?a:b);RACK.steals++;stopVoice(v,0.01);return v}
 let v=RACK.voices.find(v=>!v.active);
 if(!v){v=RACK.voices.reduce((a,b)=>a.started<b.started?a:b);RACK.steals++;stopVoice(v,0.01)}
 return v;
}
function stopVoice(v,rel){
 if(!v.active)return;
 const ctx=window.__MUSIC.ctx,t=ctx.currentTime;
 try{v.gain.gain.cancelScheduledValues(t);v.gain.gain.setTargetAtTime(0,t,Math.max(.01,rel/3));v.src.stop(t+rel+.1)}catch(e){}
 v.active=false;v.note=-1;drawVoices();
}
function pickSample(base,midi){
 let best=RACK.samples[base]||null,bd=best?Math.abs(best.root-midi):1e9;
 Object.keys(RACK.samples).forEach(k=>{if(k!==base&&k.startsWith(base)){const s=RACK.samples[k];const dd=Math.abs(s.root-midi);if(dd<bd){bd=dd;best=s}}});
 return best;
}
function emuNoteOn(midi,presetKey,vel,holdSec){
 const M=window.__MUSIC;if(!M||!M.ctx||!RACK.ready)return;
 const ctx=M.ctx,t=ctx.currentTime+.02;
 const p=PRESETS[presetKey]||PRESETS.piano;const smp=pickSample(p.sample,midi);if(!smp)return;
 const v=allocVoice();
 const src=ctx.createBufferSource();src.buffer=smp.buf;src.loop=!!smp.loop;
 if(smp.loop){src.loopStart=smp.loopStart;src.loopEnd=smp.loopEnd}
 src.playbackRate.value=Math.pow(2,(midi-smp.root)/12);
 const filt=ctx.createBiquadFilter();filt.type='lowpass';filt.Q.value=p.q;
 filt.frequency.setValueAtTime(Math.min(9000,p.cutoff*(0.7+vel*.5)),t);
 filt.frequency.exponentialRampToValueAtTime(Math.max(120,p.cutoff*.55),t+p.decay+.4);
 if(p.lfoDepth>0){const lfo=ctx.createOscillator();lfo.frequency.value=p.lfoRate;const lg=ctx.createGain();lg.gain.value=p.lfoDepth;lfo.connect(lg);lg.connect(filt.frequency);lfo.start(t);lfo.stop(t+holdSec+p.release+1)}
 const g=ctx.createGain();const peak=.16*vel;
 g.gain.setValueAtTime(0,t);
 g.gain.linearRampToValueAtTime(peak,t+p.attack);
 g.gain.setTargetAtTime(peak*p.sustain,t+p.attack,Math.max(.05,p.decay/3));
 const pan=ctx.createStereoPanner();pan.pan.value=((midi%12)-5.5)/14;
 src.connect(filt);filt.connect(g);g.connect(pan);pan.connect(RACK.out);
 const rs=ctx.createGain();rs.gain.value=p.rev;g.connect(rs);rs.connect(RACK.revSend);
 const ds=ctx.createGain();ds.gain.value=p.dly;g.connect(ds);ds.connect(RACK.dlySend);
 src.start(t);
 v.active=true;v.note=midi;v.started=t;v.src=src;v.gain=g;v.preset=presetKey;v.peak=peak;v.relAt=t+holdSec;v.p=p;
 RACK.notesPlayed++;
 const relAt=t+holdSec;
 g.gain.setTargetAtTime(0,relAt,Math.max(.02,p.release/3));
 try{src.stop(relAt+p.release+1.2)}catch(e){}
 setTimeout(()=>{if(v.started===t){v.active=false;v.note=-1;drawVoices()}},(holdSec+p.release+1.3)*1000);
 drawVoices();
 return v;
}

/* ---------- rack UI ---------- */
function el(html){const t=document.createElement('template');t.innerHTML=html.trim();return t.content.firstChild}
function buildRack(){
 const sec=document.createElement('details');sec.className='panel accordion wide';sec.id='rackPanel';
 sec.innerHTML='<summary>SOUND ENGINE</summary>'
 +'<div style="padding:12px 14px">'
 +'<div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:10px">'
 +'<button id="rackModeAnalog" style="flex:1">ANALOG</button><button id="rackModeEmu" style="flex:1">EMU8000</button><button id="rackModeLayered" style="flex:1">LAYERED</button>'
 +'</div>'
 +'<div style="border:1px solid #2a4a3a;border-radius:8px;padding:10px;margin-bottom:10px;background:#07130d">'
 +'<div style="color:#39ff14;font-size:11px;letter-spacing:.14em">UNIT 1 · ANALOG SYNTH</div>'
 +'<div id="rackMood" style="font-size:13px;color:#ffd94d;margin-top:6px">MOOD —</div>'
 +'<div id="rackMoods" style="display:flex;gap:4px;flex-wrap:wrap;margin-top:4px"></div>'
 +'<div id="rackChord" style="margin-top:4px">Chord — · pad voices idle</div>'
 +'<div style="display:flex;gap:4px;margin-top:6px" id="rackPadLeds"></div>'
 +'<div style="margin-top:6px;font-size:12px;color:#9fd8c9">Motif: <span id="rackMotif">—</span></div>'
 +'<canvas id="rackScope" width="640" height="90" style="width:100%;height:64px;background:#04100a;border:1px solid #1d3a2a;border-radius:6px;margin-top:8px"></canvas>'
 +'</div>'
 +'<div style="border:1px solid #3a3a6a;border-radius:8px;padding:10px;margin-bottom:10px;background:#0a0a1c">'
 +'<div style="color:#8ab8ff;font-size:11px;letter-spacing:.14em">UNIT 2 · EMU8000 (AWE32) SAMPLE SYNTHESIS</div>'
 +'<div id="rackRam" style="margin-top:6px;font-size:12px">RAM — / 8.0 MB · ROM 1.0 MB · 32 voices</div>'
 +'<div style="height:8px;background:#101028;border:1px solid #2a2a5a;border-radius:4px;margin-top:4px"><div id="rackRamBar" style="height:100%;width:0%;background:#4d7dff;border-radius:4px"></div></div>'
 +'<div id="rackVoices" style="display:flex;flex-wrap:wrap;gap:3px;margin-top:8px"></div>'
 +'<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px" id="rackPresets"></div>'
 +'<div id="rackActiveVoices" style="margin-top:8px;font-size:15px;color:#bcd2ff">ACTIVE VOICES 0/32</div>'
 +'<div id="rackEmuStats" style="margin-top:2px;font-size:12px;color:#9fb8ff">notes 0 · steals 0</div>'
 +'</div>'
 +'<div style="border:1px solid #4a3a2a;border-radius:8px;padding:10px;background:#140f07">'
 +'<div style="color:#ffb84d;font-size:11px;letter-spacing:.14em">UNIT 3 · FX + MASTER</div>'
 +'<div style="font-size:12px;margin-top:6px;color:#e8d8b8">Freeverb-style reverb · tempo-sync echo · stereo chorus (awebridge defaults)</div>'
 +'<div id="rackKnobs" style="display:flex;gap:10px;justify-content:space-around;margin-top:10px;flex-wrap:wrap"></div>'
 +'<div id="rackLevel" style="font-size:12px;margin-top:6px">Output — dB</div>'
 +'</div>'
 +'</div>';
 const anchor=$id('reportsPanel')||$id('proof-of-work');
 if(anchor)anchor.before(sec);else document.body.appendChild(sec);
 /* pad LEDs */
 const leds=$id('rackPadLeds');
 for(let i=0;i<5;i++){const s=el('<span style="flex:1;text-align:center;padding:4px 0;border:1px solid #2a4a3a;border-radius:5px;font-size:11px;color:#5a8a72">—</span>');s.id='padLed'+i;leds.appendChild(s)}
 /* voice grid */
 const vg=$id('rackVoices');
 for(let i=0;i<32;i++){const s=el('<span style="width:18px;height:18px;border:1px solid #2a2a5a;border-radius:3px;font-size:8px;display:flex;align-items:center;justify-content:center;color:#445">·</span>');s.id='emuV'+i;vg.appendChild(s)}
 /* presets */
 const pr=$id('rackPresets');
 Object.keys(PRESETS).forEach(k=>{const b=el('<button style="flex:1;font-size:11px;padding:6px 2px">'+PRESETS[k].name.split(' ')[0].toUpperCase()+'</button>');b.onclick=()=>{RACK.preset=k;markPresets()};b.id='preset_'+k;pr.appendChild(b)});
 markPresets();markModes();
 RACK.moodSel='auto';
 const mw=$id('rackMoods');
 if(mw){const buildMoods=()=>{if(mw.children.length||!window.__MUSIC||!window.__MUSIC.moods)return;
   ['AUTO'].concat(window.__MUSIC.moods).forEach((nm,i)=>{const b=el('<button class="btn" style="font-size:10px;padding:3px 7px">'+nm.toUpperCase()+'</button>');b.dataset.mood=i===0?'auto':String(i-1);
    b.onclick=()=>{RACK.moodSel=b.dataset.mood;window.__MUSIC.setMood(i===0?-1:i-1);markMoods()};mw.appendChild(b)});markMoods()};
  buildMoods();setInterval(buildMoods,1500);}
 /* FX knobs: drag vertically or scroll */
 const KNOBS=[['reverb','REVERB',0,1,v=>Math.round(v*100)+'%'],['chorus','CHORUS',0,1,v=>Math.round(v*100)+'%'],['echoFb','ECHO FB',0,.85,v=>Math.round(v*100)+'%'],['echoBpm','ECHO BPM',50,160,v=>Math.round(v)+''],['master','MASTER',0,1,v=>Math.round(v*100)+'%']];
 const kw=$id('rackKnobs');
 KNOBS.forEach(([key,label,min,max,fmt])=>{
  const wrap=el('<div style="text-align:center;width:62px"><div class="knob" style="width:46px;height:46px;margin:0 auto;border-radius:50%;background:radial-gradient(circle at 35% 30%,#5a4a2a,#241a08);border:2px solid #8a6a3a;position:relative;cursor:ns-resize;touch-action:none"><div class="knobPtr" style="position:absolute;left:50%;top:3px;width:3px;height:14px;background:#ffd94d;border-radius:2px;transform-origin:50% 20px"></div></div><div style="font-size:9px;letter-spacing:.1em;color:#e8d8b8;margin-top:4px">'+label+'</div><div class="knobVal" style="font-size:11px;color:#ffd94d"></div></div>');
  const knob=wrap.querySelector('.knob'),ptr=wrap.querySelector('.knobPtr'),val=wrap.querySelector('.knobVal');
  const render=()=>{const n=(RACK.fx[key]-min)/(max-min);ptr.style.transform='translateX(-50%) rotate('+(-135+n*270)+'deg)';val.textContent=fmt(RACK.fx[key])};
  render();wrap._render=render;wrap.dataset.key=key;
  let dragY=null,dragV=0;
  knob.addEventListener('pointerdown',e=>{dragY=e.clientY;dragV=RACK.fx[key];knob.setPointerCapture(e.pointerId);e.preventDefault()});
  knob.addEventListener('pointermove',e=>{if(dragY===null)return;const dv=(dragY-e.clientY)/140*(max-min);RACK.fx[key]=Math.max(min,Math.min(max,dragV+dv));render();applyFx()});
  knob.addEventListener('pointerup',()=>{dragY=null});
  knob.addEventListener('wheel',e=>{e.preventDefault();RACK.fx[key]=Math.max(min,Math.min(max,RACK.fx[key]+(e.deltaY<0?1:-1)*(max-min)*.04));render();applyFx()},{passive:false});
  kw.appendChild(wrap);
 });
 RACK._knobRender=()=>{kw.querySelectorAll('[data-key]').forEach(w=>w._render&&w._render())};
 $id('rackModeAnalog').onclick=()=>{RACK.mode='analog';markModes()};
 $id('rackModeEmu').onclick=()=>{RACK.mode='emu';markModes()};
 $id('rackModeLayered').onclick=()=>{RACK.mode='layered';markModes()};
}
function markPresets(){Object.keys(PRESETS).forEach(k=>{const b=$id('preset_'+k);if(b)b.style.background=RACK.preset===k?'#2a4a8a':''})}
function markModes(){[['rackModeAnalog','analog'],['rackModeEmu','emu'],['rackModeLayered','layered']].forEach(([id,m])=>{const b=$id(id);if(b)b.style.background=RACK.mode===m?'#14532d':''})}
function voiceLevel(v,t){
 if(!v.active||!v.p)return 0;
 const p=v.p;let lv;
 if(t<v.started+p.attack)lv=(t-v.started)/Math.max(.001,p.attack);
 else if(t<v.relAt)lv=p.sustain+(1-p.sustain)*Math.exp(-(t-v.started-p.attack)/Math.max(.05,p.decay/3));
 else lv=p.sustain*Math.exp(-(t-v.relAt)/Math.max(.02,p.release/3));
 return Math.max(0,Math.min(1,lv));
}
function drawVoices(){
 const M=window.__MUSIC;const t=M&&M.ctx?M.ctx.currentTime:0;let active=0;
 RACK.voices.forEach(v=>{const s=$id('emuV'+v.idx);if(!s)return;
  if(v.active){active++;const lv=voiceLevel(v,t);s.style.background='rgba(77,125,255,'+(.25+lv*.75)+')';s.style.color='#fff';s.style.boxShadow=lv>.5?'0 0 6px #4d7dff':'';s.textContent=noteName(v.note).replace('#','♯')}
  else{s.style.background='';s.style.color='#445';s.style.boxShadow='';s.textContent='·'}});
 const av=$id('rackActiveVoices');if(av)av.textContent='ACTIVE VOICES '+active+'/32';
 const st=$id('rackEmuStats');if(st)st.textContent='notes '+RACK.notesPlayed+' · steals '+RACK.steals+' · active '+RACK.voices.filter(v=>v.active).length+'/32';
}
function drawRam(){
 const mb=RACK.ramBytes/1048576;
 const r=$id('rackRam');if(r)r.textContent='RAM '+mb.toFixed(2)+' / 8.0 MB · ROM 1.0 MB · '+Object.keys(RACK.samples).length+' samples · CETI-GM bank · 32 voices';
 const bar=$id('rackRamBar');if(bar)bar.style.width=Math.min(100,mb/8*100)+'%';
}
function drawChord(ch,idx,name){
 RACK.chordIdx=idx;
 const c=$id('rackChord');if(c)c.textContent='Chord '+(name||CHORD_NAMES[idx%4])+' · '+ch.map(noteName).join(' ');
 ch.forEach((m,i)=>{const s=$id('padLed'+i);if(s){s.textContent=noteName(m);s.style.background='#14532d';s.style.color='#b6ffd9'}});
}
function drawMotif(){
 const m=$id('rackMotif');if(m)m.textContent=RACK.lastNotes.slice(-8).map(noteName).join(' → ')||'—';
}
/* spectrum scope */
let _scopeFrame=0;
function scopeLoop(){
 const panel=$id('rackPanel');
 if(!panel||!panel.open){setTimeout(scopeLoop,450);return} /* panel closed: no scope/voice drawing, audio keeps the thread */
 _scopeFrame++;
 if(_scopeFrame%4!==0){requestAnimationFrame(scopeLoop);return} /* ~15fps scope: keep the audio thread fed */
 const cv=$id('rackScope');if(!cv){requestAnimationFrame(scopeLoop);return}
 const M=window.__MUSIC;
 if(M&&M.ctx&&RACK.ready){
  if(!RACK.analyser){RACK.analyser=M.ctx.createAnalyser();RACK.analyser.fftSize=512;M.master.connect(RACK.analyser)}
  const g=cv.getContext('2d');const W=cv.width,H=cv.height;
  const freq=new Uint8Array(RACK.analyser.frequencyBinCount);
  RACK.analyser.getByteFrequencyData(freq);
  g.fillStyle='#04100a';g.fillRect(0,0,W,H);
  g.fillStyle='#39ff14';
  const bars=48,bw=W/bars;let peak=0;
  for(let i=0;i<bars;i++){const v=freq[Math.floor(Math.pow(i/bars,1.6)*freq.length*.7)]/255;peak=Math.max(peak,v);const h=Math.max(2,v*H);g.fillRect(i*bw+1,H-h,bw-2,h)}
  const lv=$id('rackLevel');if(lv)lv.textContent='Output '+(peak>0?(20*Math.log10(peak)).toFixed(1):'—')+' dB · engine '+(M.engine||'analog')+' · mode '+RACK.mode.toUpperCase();
 }
 if(RACK.ready&&_scopeFrame%2===0)drawVoices();
 requestAnimationFrame(scopeLoop);
}

/* ---------- music event hook ---------- */
function markMoods(){
 const w=$id('rackMoods');if(!w)return;
 w.querySelectorAll('button').forEach(b=>{const on=b.dataset.mood===String(RACK.moodSel);b.style.background=on?'#2f6b3a':'';b.style.color=on?'#eaffef':''});
}
/* ---- unified electronica layer: the soundfont engine performs WITH the analog engine ---- */
RACK.chordCount=0;RACK.lastChord=null;RACK.glimmers=0;RACK.echoes=0;
const MOOD_STYLE={
 'Deep Drift':{pad:'choir',bass:'root',glimmer:'bell',glimRate:.5,echo:0,arp:0},
 'Star Clouds':{pad:'choir',bass:'root',glimmer:'bell',glimRate:.3,echo:1,arp:0},
 'Spiral':{pad:'strings',bass:'bounce',glimmer:'harp',glimRate:.7,echo:2,arp:1},
 'Pulse':{pad:'pad',bass:'pulse',glimmer:'pluck',glimRate:.4,echo:1,arp:0},
 'Cathedral':{pad:'organ',bass:'root',glimmer:'bell',glimRate:.35,echo:0,arp:0},
 'Night Garden':{pad:'choir',bass:'fifth',glimmer:'harp',glimRate:.8,echo:1,arp:1},
 'Signal':{pad:'pad',bass:'root',glimmer:'bell',glimRate:.6,echo:2,arp:0}
};
function moodStyle(){return MOOD_STYLE[RACK.mood]||MOOD_STYLE['Deep Drift']}
function emuActive(){return RACK.ready&&(RACK.mode==='emu'||RACK.mode==='layered')}
function echoTime(){const M=window.__MUSIC;return M&&M.fx&&M.fx.dly?M.fx.dly.delayTime.value:.5}
function glimmer(){
 if(!emuActive())return;
 const st=moodStyle();if(Math.random()>st.glimRate)return;
 const ch=RACK.lastChord;if(!ch)return;
 const tones=[];ch.forEach(n=>{tones.push(n+24);tones.push(n+36)});
 const n=2+Math.floor(Math.random()*4);let t=0;
 for(let i=0;i<n;i++){const m=tones[Math.floor(Math.random()*tones.length)];const vel=.18+Math.random()*.3;const at=t;
  setTimeout(()=>{if(emuActive()){emuNoteOn(m,st.glimmer,vel,3.5);RACK.glimmers++}},at);
  t+=90+Math.random()*260}
}
setInterval(glimmer,3400);
function spiralEcho(m,pk,vel){
 const st=moodStyle();if(!st.echo)return;
 const dt=echoTime()*1000;
 for(let i=1;i<=st.echo;i++){const v=vel*Math.pow(.55,i);const at=dt*i;
  setTimeout(()=>{if(emuActive()){emuNoteOn(m,pk,v,2.4);RACK.echoes++}},at)}
}
function arpRun(chord){
 const st=moodStyle();if(!st.arp)return;
 const tones=[];chord.forEach(n=>{tones.push(n+12);tones.push(n+24)});
 const start=RACK.chordCount%tones.length;const n=4+Math.floor(Math.random()*3);
 for(let i=0;i<n;i++){const m=tones[(start+i)%tones.length];const at=350+i*330;
  setTimeout(()=>{if(emuActive())emuNoteOn(m,'piano',.32,2.6)},at)}
}
window.__musicEvent=(type,data)=>{
 if(type==='mood'){const el=$id('rackMood');if(el)el.textContent='MOOD '+data.mood.toUpperCase();RACK.mood=data.mood;markMoods()}
 if(type==='chord'){
  drawChord(data.chord,data.idx,data.name);
  RACK.lastChord=data.chord;RACK.chordCount++;
  if(emuActive()){
   const st=moodStyle();
   const pk=PAD_PRESET[RACK.preset]||st.pad;
   const rot=RACK.chordCount%data.chord.length;
   const voiced=data.chord.map((m,i)=>m+(((i+rot)%data.chord.length===0&&RACK.chordCount%3===0)?12:0));
   voiced.forEach(m=>emuNoteOn(m,pk,.45,14));
   if(RACK.chordCount%4===0)emuNoteOn(data.chord[1]+12,'strings',.3,12);
   if(st.bass==='bounce'){emuNoteOn(data.root,'bass',.7,7);setTimeout(()=>{if(emuActive())emuNoteOn(data.root+12,'bass',.5,7)},6000)}
   else if(st.bass==='fifth'){emuNoteOn(data.root,'bass',.7,14);setTimeout(()=>{if(emuActive())emuNoteOn(data.root+7,'bass',.45,6)},8000)}
   else if(st.bass==='pulse'){for(let i=0;i<4;i++)setTimeout(()=>{if(emuActive())emuNoteOn(data.root,'bass',.55,1.6)},i*900)}
   else emuNoteOn(data.root,'bass',.7,14);
   arpRun(data.chord);
  }
 }
 if(type==='note'){
  RACK.lastNotes.push(data.m);drawMotif();
  if(emuActive()){const pk=data.kind==='piano'?'piano':data.kind==='strings'?'strings':data.kind==='bell'?'bell':RACK.preset;emuNoteOn(data.m,pk,data.vel||.8,2.2);spiralEcho(data.m,pk,data.vel||.8)}
 }
};
/* analog pad level follows mode: duck analog motif when EMU-only */
setInterval(()=>{
 const M=window.__MUSIC;if(!M||!M.ctx)return;
 if(!RACK.ready){buildSamples(M.ctx);initVoices(M.ctx);RACK.ready=true;applyFx();drawRam();drawVoices();scopeLoop();
  if(M.moodName){const mel=$id('rackMood');if(mel)mel.textContent='MOOD '+M.moodName().toUpperCase();RACK.mood=M.moodName()}
  if(M.currentChord){RACK.lastChord=M.currentChord;RACK.chordCount=(M.chordIdx||0)+1;drawChord(M.currentChord,M.chordIdx||0);if(RACK.mode!=='analog'){const pk=PAD_PRESET[RACK.preset]||'pad';M.currentChord.forEach(m=>emuNoteOn(m,pk,.5,12));emuNoteOn([33,29,36,28][(M.chordIdx||0)%4],'bass',.7,12)}}
  const r=$id('rackRam');if(r)r.textContent='RAM '+(RACK.ramBytes/1048576).toFixed(2)+' / 8.0 MB · ROM 1.0 MB · '+Object.keys(RACK.samples).length+' samples · CETI-GM bank · 32 voices';
 }
 if(M.master)M.master.gain.value=RACK.mode==='emu'?RACK.fx.master*.55:RACK.fx.master;
},800);
buildRack();
})();
