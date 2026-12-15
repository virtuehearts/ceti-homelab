/* CETI plantlab soundtrack engine v3 — built-in analog synthesizer.
   Six moods rotate so the music stays in one style but never loops:
   deep drift pads, spiral hypnotic piano/string echoes, an electronic
   pulse, a slow cathedral, a warm night garden, and a sparse signal.
   Everything is synthesized live; nothing is sampled or copied. */
function musicStart(){
 if(MUSIC.started){if(MUSIC.ctx)MUSIC.ctx.resume();return}
 const AC=window.AudioContext||window.webkitAudioContext;if(!AC)return;
 MUSIC.started=true;const ctx=MUSIC.ctx=new AC({latencyHint:'playback'}); /* large hardware buffer: ambient music, glitch-proof */
 const comp=ctx.createDynamicsCompressor();comp.threshold.value=-18;comp.connect(ctx.destination);
 MUSIC.master=ctx.createGain();MUSIC.master.gain.value=.55;MUSIC.master.connect(comp);
 const master=MUSIC.master;
 MUSIC.analyser=ctx.createAnalyser();MUSIC.analyser.fftSize=256;master.connect(MUSIC.analyser);
 /* generated dark hall reverb */
 const conv=ctx.createConvolver();const len=ctx.sampleRate*3.5;const ir=ctx.createBuffer(2,len,ctx.sampleRate);
 for(let c=0;c<2;c++){const d=ir.getChannelData(c);let lp=0;for(let i=0;i<len;i++){const w=(Math.random()*2-1)*Math.pow(1-i/len,2.6);lp+=.12*(w-lp);d[i]=lp*2.2}}
 conv.buffer=ir;const wet=ctx.createGain();wet.gain.value=.35;conv.connect(wet);wet.connect(master);
 /* ping-pong spiral echo: two dotted delays cross-feeding */
 const dlyL=ctx.createDelay(2),dlyR=ctx.createDelay(2);
 const fbL=ctx.createGain(),fbR=ctx.createGain();fbL.gain.value=.42;fbR.gain.value=.42;
 const dwet=ctx.createGain();dwet.gain.value=.3;
 const panL=ctx.createStereoPanner();panL.pan.value=-.55;const panR=ctx.createStereoPanner();panR.pan.value=.55;
 const echoIn=ctx.createGain();
 echoIn.connect(dlyL);dlyL.connect(fbL);fbL.connect(dlyR);dlyR.connect(fbR);fbR.connect(dlyL);
 dlyL.connect(panL);dlyR.connect(panR);panL.connect(dwet);panR.connect(dwet);dwet.connect(master);dwet.connect(conv);
 /* analog chorus */
 const chD=ctx.createDelay(.05);chD.delayTime.value=.012;const chWet=ctx.createGain();chWet.gain.value=.28;
 const lfo=ctx.createOscillator();lfo.frequency.value=.17;const lfoG=ctx.createGain();lfoG.gain.value=.004;lfo.connect(lfoG);lfoG.connect(chD.delayTime);lfo.start();
 const chIn=ctx.createGain();chIn.connect(chD);chD.connect(chWet);chWet.connect(master);
 MUSIC.fx={wet,fb:fbL,dwet,dly:dlyL,chWet,chD,comp};
 MUSIC.verbIn=conv;MUSIC.delayIn=echoIn;
 MUSIC.engine='analog-synth-v3';
 const mf=m=>440*Math.pow(2,(m-69)/12);
 const MOODS=[
  {name:'Deep Drift', chords:[[45,52,55,59,64],[41,48,52,57,60],[48,55,59,62,64],[40,47,52,55,59]], names:['Am9','Fmaj7','Cmaj9','Em7'], bpm:90, density:.5, bright:900, motif:'drift', sub:.5},
  {name:'Spiral', chords:[[45,52,57,64],[43,50,55,62],[41,48,53,60],[44,51,56,63]], names:['Am','G','F','G#dim'], bpm:112, density:.85, bright:1400, motif:'spiral', sub:.35},
  {name:'Pulse', chords:[[45,52,57,60],[45,52,57,60],[43,50,55,59],[41,48,53,57]], names:['Am','Am','G','F'], bpm:122, density:.7, bright:1800, motif:'pulse', sub:.8},
  {name:'Cathedral', chords:[[48,55,60,64],[45,52,57,60],[43,50,55,59],[48,55,60,64]], names:['C','Am','G','C'], bpm:72, density:.3, bright:700, motif:'bell', sub:.3},
  {name:'Night Garden', chords:[[46,53,57,62],[44,51,56,60],[43,50,55,62],[45,52,57,64]], names:['Bbmaj7','Abmaj7','G9','Am9'], bpm:84, density:.55, bright:1000, motif:'drift', sub:.45},
  {name:'Signal', chords:[[45,52,59],[40,47,54],[43,50,57],[45,52,59]], names:['Am','Em','G','Am'], bpm:96, density:.25, bright:1200, motif:'signal', sub:.25},
  {name:'Star Clouds', chords:[[50,57,60,64],[46,53,57,62],[41,48,52,60],[45,52,55,59,64]], names:['Dm9','Bbmaj7','Fmaj7','Am9'], bpm:62, density:.28, bright:650, motif:'drift', sub:.55}
 ];
 let moodIdx=0, moodAuto=true, chordIdx=0, moodUntil=0;
 MUSIC.moods=MOODS.map(m=>m.name);
 MUSIC.setMood=i=>{if(i<0){moodAuto=true;return}moodAuto=false;moodIdx=i%MOODS.length;moodUntil=ctx.currentTime+150;applyMood()};
 MUSIC.moodName=()=>MOODS[moodIdx].name;
 function applyMood(){
  const m=MOODS[moodIdx];
  dlyL.delayTime.value=60/m.bpm*.75;dlyR.delayTime.value=60/m.bpm*.75*1.333;
  if(window.__musicEvent)window.__musicEvent('mood',{mood:m.name,idx:moodIdx});
  if(window.ttyLine)ttyLine('[MUSIC] mood: '+m.name);
 }
 function padVoices(chord,bright,pan,t0){
  const t=t0||ctx.currentTime;const dur=16+Math.random()*8;
  chord.forEach((m,i)=>{
   [-6,5].forEach(det=>{
    const o=ctx.createOscillator();o.type=i%2?'sawtooth':'square';o.frequency.value=mf(m);o.detune.value=det+(Math.random()*4-2);
    const f1=ctx.createBiquadFilter();f1.type='lowpass';f1.Q.value=.9;
    f1.frequency.setValueAtTime(bright*.6,t);f1.frequency.linearRampToValueAtTime(bright,t+dur*.4);f1.frequency.linearRampToValueAtTime(bright*.5,t+dur);
    const drift=ctx.createOscillator();drift.frequency.value=.05+Math.random()*.06;const dg=ctx.createGain();dg.gain.value=bright*.12;drift.connect(dg);dg.connect(f1.frequency);drift.start(t);drift.stop(t+dur+1);
    const g=ctx.createGain();g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(.028,t+dur*.3);g.gain.setValueAtTime(.028,t+dur*.65);g.gain.linearRampToValueAtTime(0,t+dur);
    const p=ctx.createStereoPanner();p.pan.value=pan+(i-(chord.length-1)/2)*.18;
    o.connect(f1);f1.connect(g);g.connect(p);p.connect(master);p.connect(conv);p.connect(chIn);
    o.start(t);o.stop(t+dur+.2);
   });
  });
  const so=ctx.createOscillator();so.type='sine';so.frequency.value=mf(chord[0]-12);
  const sg=ctx.createGain();sg.gain.setValueAtTime(0,t);sg.gain.linearRampToValueAtTime(.14*MOODS[moodIdx].sub,t+3);sg.gain.linearRampToValueAtTime(0,t+dur);
  so.connect(sg);sg.connect(master);so.start(t);so.stop(t+dur+.2);
  MUSIC.currentChord=chord.slice();MUSIC.chordIdx=chordIdx;
  if(window.__musicEvent)window.__musicEvent('chord',{chord:chord.slice(),root:chord[0],idx:chordIdx,name:MOODS[moodIdx].names[chordIdx%MOODS[moodIdx].chords.length]});
 }
 function pianoNote(m,vel,t0){
  const t=t0||ctx.currentTime;
  [[1,.5],[2,.18],[3,.07]].forEach(([mult,amp])=>{
   const o=ctx.createOscillator();o.type='triangle';o.frequency.value=mf(m)*mult;
   const g=ctx.createGain();g.gain.setValueAtTime(amp*vel,t);g.gain.exponentialRampToValueAtTime(.0001,t+2.6/mult);
   o.connect(g);g.connect(master);g.connect(echoIn);g.connect(conv);o.start(t);o.stop(t+2.8);
  });
  const nb=ctx.createBuffer(1,ctx.sampleRate*.03,ctx.sampleRate);const nd=nb.getChannelData(0);
  for(let i=0;i<nd.length;i++)nd[i]=(Math.random()*2-1)*(1-i/nd.length);
  const ns=ctx.createBufferSource();ns.buffer=nb;const nf=ctx.createBiquadFilter();nf.type='bandpass';nf.frequency.value=2400;
  const ng=ctx.createGain();ng.gain.value=.12*vel;ns.connect(nf);nf.connect(ng);ng.connect(master);ns.start(t);
  if(window.__musicEvent)window.__musicEvent('note',{m,vel,t,kind:'piano',mood:MOODS[moodIdx].name});
 }
 function stringNote(m,vel,hold,t0){
  const t=t0||ctx.currentTime;
  [-7,0,7].forEach(det=>{
   const o=ctx.createOscillator();o.type='sawtooth';o.frequency.value=mf(m);o.detune.value=det;
   const f=ctx.createBiquadFilter();f.type='lowpass';f.frequency.value=1500;f.Q.value=.5;
   const vib=ctx.createOscillator();vib.frequency.value=5.2;const vg=ctx.createGain();vg.gain.value=4;vib.connect(vg);vg.connect(o.detune);vib.start(t);vib.stop(t+hold+1);
   const g=ctx.createGain();g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(.03*vel,t+.4);g.gain.setValueAtTime(.03*vel,t+hold);g.gain.linearRampToValueAtTime(0,t+hold+1.2);
   o.connect(f);f.connect(g);g.connect(master);g.connect(echoIn);g.connect(conv);o.start(t);o.stop(t+hold+1.4);
  });
  if(window.__musicEvent)window.__musicEvent('note',{m,vel,t,kind:'strings',mood:MOODS[moodIdx].name});
 }
 function bellNote(m,vel,t0){
  const t=t0||ctx.currentTime;
  [[1,.16],[2.76,.05],[5.4,.02]].forEach(([mult,amp])=>{
   const o=ctx.createOscillator();o.type='sine';o.frequency.value=mf(m)*mult;
   const g=ctx.createGain();g.gain.setValueAtTime(amp*vel,t);g.gain.exponentialRampToValueAtTime(.0001,t+3.4/mult);
   o.connect(g);g.connect(master);g.connect(echoIn);g.connect(conv);o.start(t);o.stop(t+3.6);
  });
  if(window.__musicEvent)window.__musicEvent('note',{m,vel,t,kind:'bell',mood:MOODS[moodIdx].name});
 }
 function pulseNote(m,vel,t0){
  const t=t0||ctx.currentTime;
  const o=ctx.createOscillator();o.type='square';o.frequency.value=mf(m);
  const f=ctx.createBiquadFilter();f.type='lowpass';f.frequency.setValueAtTime(2200,t);f.frequency.exponentialRampToValueAtTime(300,t+.22);
  const g=ctx.createGain();g.gain.setValueAtTime(.09*vel,t);g.gain.exponentialRampToValueAtTime(.0001,t+.28);
  o.connect(f);f.connect(g);g.connect(master);g.connect(echoIn);o.start(t);o.stop(t+.3);
  if(window.__musicEvent)window.__musicEvent('note',{m,vel,t,kind:'pulse',mood:MOODS[moodIdx].name});
 }
 function ambience(atTime){
  if(!MUSIC.on)return 8000;
  const t=atTime||ctx.currentTime;const dur=10+Math.random()*14;
  const nb=ctx.createBuffer(1,ctx.sampleRate*dur,ctx.sampleRate);const nd=nb.getChannelData(0);let lp=0;
  for(let i=0;i<nd.length;i++){const w=Math.random()*2-1;lp+=.02*(w-lp);nd[i]=lp*Math.sin(Math.PI*i/nd.length)}
  const src=ctx.createBufferSource();src.buffer=nb;
  const f=ctx.createBiquadFilter();f.type='lowpass';f.frequency.value=380;
  const g=ctx.createGain();g.gain.value=.05;
  src.connect(f);f.connect(g);g.connect(master);g.connect(conv);src.start(t);
  if(Math.random()<.5)bellNote(76+Math.floor(Math.random()*5)*2,.25,t+2+Math.random()*6);
  return dur*700;
 }
 let spiralStep=0;
 function motif(atTime){
  if(!MUSIC.on)return 6000;
  const m=MOODS[moodIdx];const chord=m.chords[chordIdx%m.chords.length];
  const tones=[];chord.forEach(n=>{tones.push(n+12);tones.push(n+24)});
  const phraseLen=m.motif==='spiral'?8:m.motif==='pulse'?6:m.motif==='signal'?2:3+Math.floor(Math.random()*3);
  let wait=0;
  for(let i=0;i<phraseLen;i++){
   if(Math.random()>m.density+.25)continue;
   let note;
   if(m.motif==='spiral'){note=tones[(spiralStep+i)%tones.length]+(Math.floor((spiralStep+i)/tones.length)%2?12:0)}
   else if(m.motif==='pulse'){note=chord[i%chord.length]+12}
   else{note=tones[Math.floor(Math.random()*tones.length)]}
   const vel=.4+Math.random()*.5;const at=wait;
   const tNote=(atTime||ctx.currentTime+.2)+at/1000;
   if(m.motif==='spiral'){i%2?pianoNote(note,vel,tNote):stringNote(note,vel,1.8,tNote)}
   else if(m.motif==='pulse'){pulseNote(note,vel,tNote)}
   else if(m.motif==='bell'){bellNote(note,vel,tNote)}
   else if(m.motif==='signal'){bellNote(note,.3,tNote)}
   else{pianoNote(note,vel*.8,tNote)}
   wait+=m.motif==='spiral'?420:m.motif==='pulse'?300:900+Math.random()*1400;
  }
  spiralStep+=phraseLen;
  return wait+4000+Math.random()*9000;
 }
 let nextChordAt=0,nextMotifAt=0,nextAmbAt=0;
 function schedTick(){
  if(!MUSIC.on)return;
  const now=ctx.currentTime;
  if(nextChordAt<now-.05||nextMotifAt<now-.05)MUSIC.stats.late++;
  if(nextChordAt<now)nextChordAt=now+.1;if(nextMotifAt<now)nextMotifAt=now+.3;if(nextAmbAt<now)nextAmbAt=now+.2;
  const ahead=now+1.4;MUSIC.stats.ticks++;
  if(moodAuto&&ctx.currentTime>moodUntil){moodIdx=(moodIdx+1+Math.floor(Math.random()*2))%MOODS.length;moodUntil=ctx.currentTime+100+Math.random()*80;applyMood()}
  while(nextChordAt<ahead){const m=MOODS[moodIdx];const chord=m.chords[chordIdx%m.chords.length];padVoices(chord,m.bright,Math.random()*.4-.2,nextChordAt);chordIdx++;nextChordAt+=15+Math.random()*7}
  while(nextMotifAt<ahead){nextMotifAt+=motif(nextMotifAt)/1000}
  while(nextAmbAt<ahead){nextAmbAt+=ambience(nextAmbAt)/1000}
 }
 MUSIC.on=true;
 moodUntil=ctx.currentTime+120;applyMood();
 nextChordAt=ctx.currentTime+.15;nextMotifAt=ctx.currentTime+1.2;nextAmbAt=ctx.currentTime+.4;
 MUSIC.stats=MUSIC.stats||{late:0,ticks:0};schedTick();MUSIC._sched=setInterval(schedTick,100);
}
