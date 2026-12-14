function musicStart(){
 if(MUSIC.started){if(MUSIC.ctx)MUSIC.ctx.resume();return}
 const AC=window.AudioContext||window.webkitAudioContext;if(!AC)return;
 MUSIC.started=true;const ctx=MUSIC.ctx=new AC();
 MUSIC.master=ctx.createGain();MUSIC.master.gain.value=.55;
 const comp=ctx.createDynamicsCompressor();comp.threshold.value=-18;comp.ratio.value=4;
 MUSIC.master.connect(comp);comp.connect(ctx.destination);
 /* generated impulse reverb: long, dark, deep-space */
 const len=Math.floor(ctx.sampleRate*6),imp=ctx.createBuffer(2,len,ctx.sampleRate);
 for(let ch=0;ch<2;ch++){let d=imp.getChannelData(ch);let lp=0;for(let i=0;i<len;i++){const w=Math.random()*2-1;lp=lp*.72+w*.28;d[i]=lp*Math.pow(1-i/len,2.2)}}
 const verb=ctx.createConvolver();verb.buffer=imp;const wet=ctx.createGain();wet.gain.value=.55;
 MUSIC.master.connect(verb);verb.connect(wet);wet.connect(comp);MUSIC.verbIn=verb;
 /* dotted-eighth style feedback delay for the motif */
 const dly=ctx.createDelay(2);dly.delayTime.value=.68;const fb=ctx.createGain();fb.gain.value=.42;
 const dfilt=ctx.createBiquadFilter();dfilt.type='lowpass';dfilt.frequency.value=2200;
 const dwet=ctx.createGain();dwet.gain.value=.2;
 MUSIC.master.connect(dly);dly.connect(dfilt);dfilt.connect(fb);fb.connect(dly);dfilt.connect(dwet);dwet.connect(comp);MUSIC.delayIn=dly;
 /* gentle analog chorus */
 const chD=ctx.createDelay(.05);chD.delayTime.value=.013;const chLfo=ctx.createOscillator();chLfo.frequency.value=.22;
 const chG=ctx.createGain();chG.gain.value=.004;chLfo.connect(chG);chG.connect(chD.delayTime);chLfo.start();
 const chWet=ctx.createGain();chWet.gain.value=.35;MUSIC.master.connect(chD);chD.connect(chWet);chWet.connect(comp);
 MUSIC.fx={wet,fb,dwet,dly,chWet,chD,comp};
 /* chord field: Am9 - Fmaj7 - Cmaj9 - Em7 (MIDI), 16s each */
 const chords=[[45,52,55,59,64],[41,48,52,57,60],[48,55,59,62,64],[40,47,50,55,59]];
 const roots=[33,29,36,28];let ci=0;MUSIC.currentChord=chords[0];
 /* analog pad voice: detuned saws + square sub through a 2-pole ladder-ish filter */
 function padVoice(m,t,dur,peak){
  const f1=ctx.createBiquadFilter();f1.type='lowpass';f1.Q.value=.8;
  const f2=ctx.createBiquadFilter();f2.type='lowpass';f2.Q.value=.5;
  const base=420+Math.random()*160;
  f1.frequency.setValueAtTime(base,t);f1.frequency.linearRampToValueAtTime(base*1.7,t+dur*.45);f1.frequency.linearRampToValueAtTime(base*.8,t+dur);
  f2.frequency.value=base*2.2;
  const g=ctx.createGain();g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(peak,t+dur*.3);g.gain.linearRampToValueAtTime(0,t+dur);
  f1.connect(f2);f2.connect(g);g.connect(MUSIC.master);g.connect(MUSIC.verbIn);
  [[ 'sawtooth',-6],['sawtooth',6],['square',0]].forEach(([type,det],k)=>{
   const o=ctx.createOscillator();o.type=type;o.frequency.value=mf(m);o.detune.value=det;
   const og=ctx.createGain();og.gain.value=k<2?1:.28;
   const drift=ctx.createOscillator();drift.frequency.value=.04+Math.random()*.05;const dg=ctx.createGain();dg.gain.value=3.5;
   drift.connect(dg);dg.connect(o.detune);drift.start(t);drift.stop(t+dur+.2);
   o.connect(og);og.connect(f1);o.start(t);o.stop(t+dur+.2)});
 }
 const pad=()=>{if(!MUSIC.on)return;const t=ctx.currentTime,ch=chords[ci%chords.length];MUSIC.currentChord=ch;MUSIC.chordIdx=ci;const root=roots[ci%roots.length];ci++;if(window.__musicEvent)__musicEvent('chord',{chord:ch,root,idx:MUSIC.chordIdx});
  ch.forEach((m,k)=>padVoice(m,t,17.5,k<2?.045:.02));
  /* slow sub pulse on the root */
  const sub=ctx.createOscillator();sub.type='sine';sub.frequency.value=mf(root);
  const sg=ctx.createGain();sg.gain.setValueAtTime(0,t);sg.gain.linearRampToValueAtTime(.06,t+5);sg.gain.linearRampToValueAtTime(.03,t+11);sg.gain.linearRampToValueAtTime(0,t+17);
  sub.connect(sg);sg.connect(MUSIC.master);sub.start(t);sub.stop(t+17.5);
  MUSIC.timers.push(setTimeout(pad,16000))};
 /* sparse EP/bell motif: original random-walk phrases over chord tones, long silences */
 let motifIdx=2;
 function epNote(m,t,vel){if(window.__musicEvent)__musicEvent('note',{m,vel,t});
  const partials=[[1,1,4.2],[2.76,.32,2.4],[5.4,.1,1.1]];
  const g=ctx.createGain();g.gain.value=vel;g.connect(MUSIC.master);g.connect(MUSIC.verbIn);g.connect(MUSIC.delayIn);
  partials.forEach(([mult,amp,dec])=>{
   const o=ctx.createOscillator();o.type='sine';o.frequency.value=mf(m)*mult;
   const og=ctx.createGain();og.gain.setValueAtTime(amp*.09,t);og.gain.exponentialRampToValueAtTime(.0006,t+dec);
   o.connect(og);og.connect(g);o.start(t);o.stop(t+dec+.1)});
 }
 const motif=()=>{if(!MUSIC.on)return;const ch=MUSIC.currentChord||chords[0];
  const pool=[...ch.map(m=>m+12),ch[1]+24,ch[3]+24];
  const notes=2+Math.floor(Math.random()*4);let t=ctx.currentTime+.1;
  for(let i=0;i<notes;i++){
   motifIdx=Math.max(0,Math.min(pool.length-1,motifIdx+(Math.random()<.5?-1:1)*(Math.random()<.25?2:1)));
   epNote(pool[motifIdx],t,.8+Math.random()*.4);
   t+=.85+Math.random()*1.5;
  }
  MUSIC.timers.push(setTimeout(motif,(t-ctx.currentTime)*1000+3500+Math.random()*6500))};
 /* distant ship ambience: filtered noise swell + rare sonar ping */
 const ambience=()=>{if(!MUSIC.on)return;const t=ctx.currentTime;const dur=10+Math.random()*6;
  const buf=ctx.createBuffer(1,Math.floor(ctx.sampleRate*dur),ctx.sampleRate),d=buf.getChannelData(0);
  let lp=0;for(let i=0;i<d.length;i++){const w=Math.random()*2-1;lp=lp*.985+w*.015;d[i]=lp*3}
  const src=ctx.createBufferSource();src.buffer=buf;
  const bp=ctx.createBiquadFilter();bp.type='bandpass';bp.frequency.value=240+Math.random()*300;bp.Q.value=.7;
  const g=ctx.createGain();g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(.05,t+dur*.4);g.gain.linearRampToValueAtTime(0,t+dur);
  src.connect(bp);bp.connect(g);g.connect(MUSIC.master);g.connect(MUSIC.verbIn);src.start(t);src.stop(t+dur+.1);
  if(Math.random()<.4){const pt=t+2+Math.random()*4;const o=ctx.createOscillator();o.type='sine';o.frequency.value=740+Math.random()*260;
   const pg=ctx.createGain();pg.gain.setValueAtTime(.016,pt);pg.gain.exponentialRampToValueAtTime(.0004,pt+3.2);
   o.connect(pg);pg.connect(MUSIC.master);pg.connect(MUSIC.verbIn);o.start(pt);o.stop(pt+3.4)}
  MUSIC.timers.push(setTimeout(ambience,dur*1000+4000+Math.random()*8000))};
 pad();MUSIC.timers.push(setTimeout(motif,2600));MUSIC.timers.push(setTimeout(ambience,1200));
 MUSIC.engine='analog-synth-v2';
}
