(() => {
  const root=document.querySelector('#sp-scale-finder'); if(!root)return;
  const $=s=>root.querySelector(s);
  const names=['C','C♯','D','E♭','E','F','F♯','G','A♭','A','B♭','B'];
  const scales=[
  ['Major (Ionian)',[0,2,4,5,7,9,11],[0,1,2,3,4,5,6]],
  ['Natural minor (Aeolian)',[0,2,3,5,7,8,10],[0,1,2,3,4,5,6]],
  ['Harmonic minor',[0,2,3,5,7,8,11],[0,1,2,3,4,5,6]],
  ['Melodic minor (ascending / jazz)',[0,2,3,5,7,9,11],[0,1,2,3,4,5,6]],
  ['Major pentatonic',[0,2,4,7,9],[0,1,2,4,5]],
  ['Minor pentatonic',[0,3,5,7,10],[0,2,3,4,6]],
  ['Blues',[0,3,5,6,7,10],[0,2,3,4,4,6]],
  ['Dorian',[0,2,3,5,7,9,10],[0,1,2,3,4,5,6]],
  ['Phrygian',[0,1,3,5,7,8,10],[0,1,2,3,4,5,6]],
  ['Lydian',[0,2,4,6,7,9,11],[0,1,2,3,4,5,6]],
  ['Mixolydian',[0,2,4,5,7,9,10],[0,1,2,3,4,5,6]],
  ['Locrian',[0,1,3,5,6,8,10],[0,1,2,3,4,5,6]],
  ['Whole tone',[0,2,4,6,8,10]],
  ['Chromatic',[0,1,2,3,4,5,6,7,8,9,10,11]],
  ['Diminished (whole–half)',[0,2,3,5,6,8,9,11]],
  ['Diminished (half–whole)',[0,1,3,4,6,7,9,10]],
  ['Phrygian dominant',[0,1,4,5,7,8,10],[0,1,2,3,4,5,6]],
  ['Hungarian minor',[0,2,3,6,7,8,11],[0,1,2,3,4,5,6]]
  ];
  const roots=['C','C♯','D♭','D','D♯','E♭','E','F','F♯','G♭','G','G♯','A♭','A','A♯','B♭','B'];
  const letters='CDEFGAB', naturals=[0,2,4,5,7,9,11];
  const pc=n=>((n%12)+12)%12;
  const rootPC=s=>pc(naturals[letters.indexOf(s[0])]+(s.includes('♯')?1:s.includes('♭')?-1:0));
  const spell=(n,degree,r)=>{if(degree==null)return names[pc(n)];const idx=(letters.indexOf(r[0])+degree)%7;let d=pc(n-naturals[idx]);if(d>6)d-=12;return letters[idx]+(d>0?'♯'.repeat(d):'♭'.repeat(-d));};
  const add=(el,v,t)=>{const o=document.createElement('option');o.value=v;o.textContent=t;el.append(o);};
  roots.forEach(n=>add($('[data-root]'),n,n));
  scales.forEach((s,i)=>add($('[data-scale]'),i,s[0]));
  let ctx, playing=[], timer, run=0, keys=new Map(), samples=new Map(), current=[], pianoLoadPromise;
  // Match the chord finder's Salamander Grand Piano V3 sample bank and playback envelope.
  const pianoSampleBase = 'https://tonejs.github.io/audio/salamander/';
  const pianoSampleNotes = [
    [24, 'C1'], [36, 'C2'], [42, 'Fs2'], [48, 'C3'],
    [54, 'Fs3'], [60, 'C4'], [66, 'Fs4'], [72, 'C5'],
    [78, 'Fs5'], [84, 'C6'], [96, 'C7'],
  ];
  async function audio(){
    const Audio=window.AudioContext||window.webkitAudioContext;
    if(!Audio)throw Error('Audio unavailable');
    ctx ||= new Audio();
    if(ctx.state!=='running')await ctx.resume();
    return ctx;
  }
  async function loadPianoSamples(){
    if(!pianoLoadPromise){
      pianoLoadPromise=Promise.allSettled(pianoSampleNotes.map(async ([midi,name])=>{
        const response=await fetch(pianoSampleBase+name+'.mp3');
        if(!response.ok)throw Error('Piano sample unavailable');
        samples.set(midi,await ctx.decodeAudioData(await response.arrayBuffer()));
      }));
    }
    await pianoLoadPromise;
    if(!samples.size)pianoLoadPromise=undefined;
  }
  function track(source,envelope,end){
    playing.push(source);
    source.onended=()=>{playing=playing.filter(x=>x!==source);source.disconnect();envelope.disconnect();};
    source.stop(end+.01);
  }
  function sound(midi,time,gate=null){
    if(samples.size){
      const nearest=[...samples.keys()].sort((a,b)=>Math.abs(a-midi)-Math.abs(b-midi))[0];
      const source=ctx.createBufferSource(),envelope=ctx.createGain();
      source.buffer=samples.get(nearest);
      source.playbackRate.value=2**((midi-nearest)/12);
      const duration=Math.min(source.buffer.duration/source.playbackRate.value,4);
      const release=gate===null?.2:.035;
      const end=time+Math.max(.05,Math.min(duration,gate===null?duration:gate+release)),volume=.56;
      envelope.gain.setValueAtTime(.0001,time);
      envelope.gain.exponentialRampToValueAtTime(volume,time+.012);
      envelope.gain.setValueAtTime(volume,Math.max(time+.013,end-release));
      envelope.gain.exponentialRampToValueAtTime(.0001,end);
      source.connect(envelope).connect(ctx.destination);
      source.start(time);track(source,envelope,end);
      return;
    }
    const frequency=440*2**((midi-69)/12);
    for(const [harmonic,strength,decay] of [[1,1,.85],[2,.32,.46],[3,.13,.24]]){
      if(frequency*harmonic>=ctx.sampleRate/2)continue;
      const oscillator=ctx.createOscillator(),envelope=ctx.createGain();
      oscillator.frequency.value=frequency*harmonic;
      envelope.gain.setValueAtTime(.0001,time);
      envelope.gain.exponentialRampToValueAtTime(.19*strength,time+.009);
      const end=time+Math.min(decay,gate===null?decay:gate+.035);
      if(gate!==null&&end<time+decay){
        const releaseStart=Math.max(time+.01,end-.035);
        const level=(.19*strength)*Math.pow(.0001/(.19*strength),(releaseStart-time-.009)/(decay-.009));
        envelope.gain.exponentialRampToValueAtTime(level,releaseStart);
      }
      envelope.gain.exponentialRampToValueAtTime(.0001,end);
      oscillator.connect(envelope).connect(ctx.destination);
      oscillator.start(time);track(oscillator,envelope,end);
    }
  }
  async function preparePiano(id){
    await audio();
    if(id!==run)return false;
    if(!pianoLoadPromise)$('[data-status]').textContent='Loading acoustic grand piano samples…';
    await loadPianoSamples();
    return id===run;
  }
  function stop(){run++;clearInterval(timer);playing.forEach(s=>{try{s.stop()}catch{}});playing=[];keys.forEach(k=>k.classList.remove('playing'));$('[data-status]').textContent='';}
  function render(){stop();const r=$('[data-root]').value,s=scales[+$('[data-scale]').value],p=rootPC(r),oct=+$('[data-octave]').value,base=60+p;current=[];for(let i=0;i<oct;i++)s[1].forEach((v,j)=>current.push({n:base+12*i+v,label:spell(p+v,s[2]?.[j],r)}));current.push({n:base+12*oct,label:r});
  $('[data-name]').textContent=r+' '+s[0];$('[data-notes]').textContent=[...current.slice(0,s[1].length).map(x=>x.label),r].join(' · ');
  const intervals=s[1].concat(12).slice(1).map((v,i)=>v-s[1][i]);$('[data-steps]').textContent=intervals.map(v=>v===1?'H':v===2?'W':v===3?'W+H':v+' semitones').join(' – ');
  const keyboard=$('[data-keyboard]');keyboard.replaceChildren();keys.clear();const last=Math.ceil((base+12*oct-60)/12)*12+60;const black=new Set([1,3,6,8,10]);let whites=0;for(let n=60;n<=last;n++)if(!black.has(pc(n)))whites++;keyboard.style.setProperty('--white-count',whites);
  let count=0;for(let n=60;n<=last;n++){const b=document.createElement('button'),isBlack=black.has(pc(n)),note=current.find(x=>x.n===n);b.type='button';b.className='sp-scale-key '+(isBlack?'black':'white')+(note?' selected':'')+(note&&pc(n)===p?' tonic':'');b.textContent=note?note.label:(!isBlack?names[pc(n)]:'');b.setAttribute('aria-label',(note?.label||names[pc(n)])+(Math.floor(n/12)-1));if(isBlack)b.style.left=(count/whites*100)+'%';else count++;b.addEventListener('click',async()=>{stop();const id=run;try{if(!await preparePiano(id))return;sound(n,ctx.currentTime+.015);$('[data-status]').textContent=samples.size?'':'Piano samples unavailable; using synthesized audio instead.'}catch{if(id===run)$('[data-status]').textContent='Audio unavailable in this browser.'}});keys.set(n,b);keyboard.append(b);}
  const chords=$('[data-chords]');chords.replaceChildren();if(s[1].length===7){s[1].forEach((v,i)=>{const third=(s[1][(i+2)%7]-v+12)%12,fifth=(s[1][(i+4)%7]-v+12)%12;const suffix=third===4&&fifth===7?'':third===3&&fifth===7?'m':third===3&&fifth===6?'dim':third===4&&fifth===8?'aug':null;const span=document.createElement('span');span.textContent=spell(p+v,s[2]?.[i],r)+(suffix===null?' ('+third+','+fifth+')':suffix);chords.append(span);});}else chords.textContent='Triad suggestions are shown for seven-note scales.';
  }
  async function play(){stop();const id=run;try{if(!await preparePiano(id))return;let notes=current.map(x=>x.n);const dir=$('[data-direction]').value;if(dir==='down')notes.reverse();if(dir==='both')notes=notes.concat(notes.slice(0,-1).reverse());const step=60/(+$('[data-tempo]').value),start=ctx.currentTime+.08;notes.forEach((n,i)=>sound(n,start+i*step,step));$('[data-status]').textContent=samples.size?'Playing scale':'Playing scale (synthesized fallback)';timer=setInterval(()=>{const i=Math.floor((ctx.currentTime-start)/step);keys.forEach(k=>k.classList.remove('playing'));if(i>=notes.length){clearInterval(timer);$('[data-status]').textContent='Finished';}else if(i>=0)keys.get(notes[i])?.classList.add('playing');},30);}catch{if(id===run)$('[data-status]').textContent='Audio unavailable in this browser.'}}
  ['root','scale','octave'].forEach(x=>$('[data-'+x+']').addEventListener('change',render));
  $('[data-tempo]').addEventListener('input',e=>{$('[data-bpm]').textContent=e.target.value;stop()});
  $('[data-play]').addEventListener('click',play);$('[data-stop]').addEventListener('click',stop);
  render();
})();