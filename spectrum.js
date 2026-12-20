// Each destination reads a band index and gain from the video settings.
// Keep indices stable: they are stored in the player's browser.
const spectrumBands=[
  ["subBass",25,80],["bass",80,160],["lowMid",160,400],
  ["mid",400,2000],["treble",2000,8000]
];
const visualRoutes={
  peaks:[0,100], grid:[0,100], glow:[2,70], skyline:[3,70], sparkle:[4,60]
};
const visualFields=["reactive","intensity"];
for(const key of Object.keys(visualRoutes))visualFields.push(key+"Band",key);
const musicVisuals=(()=>{
  let analyser,output,bins,last=0,sampled=-Infinity,track,live=false,failed=false;
  const bands=spectrumBands.map(()=>({}));
  const signals={};
  for(const key of Object.keys(visualRoutes))signals[key]=0;
  const waves=[];
  let gridBand=-1;
  function reset(){
    // Discard the FFT window on seek, pause or track change. Otherwise a
    // transient from the previous song can trigger the new song's first wave.
    if(analyser){
      source.disconnect(analyser);
      analyser=null;
    }
    for(const b of bands)Object.assign(b,{peak:.014,fast:0,slow:0,level:0,kick:0,previous:0,hit:-Infinity});
    for(const k in signals)signals[k]=0;
    waves.length=0;
    live=false;sampled=-Infinity;
  }
  reset();
  function volume(){
    // Measure the playlist before the user's gain, independently of game sounds.
    if(output)output.gain.setTargetAtTime(options.muted?0:options.music/100,audio.currentTime,.008);
    music.volume=output?1:options.music/100;
    music.muted=options.muted;
  }
  // A media element can have only one Web Audio source. Horizon listens
  // after the volume control, while the classic FFT taps the unscaled input.
  let source;
  function musicBus(){
    if(output)return output;
    const gain=audio.createGain();
    gain.gain.value=options.muted?0:options.music/100;
    gain.connect(audio.destination);
    source=audio.createMediaElementSource(music);
    source.connect(gain);
    output=gain;volume();
    return output;
  }
  function attach(){
    if(analyser||failed||!audio||audio.state!=="running")return;
    try{
      const fft=audio.createAnalyser();
      fft.fftSize=4096;fft.smoothingTimeConstant=0;
      bins=new Float32Array(fft.frequencyBinCount);
      musicBus();
      source.connect(fft);
      analyser=fft;
      retune();
    }catch(error){failed=true;console.warn("Spectrum unavailable",error)}
  }
  function retune(){
    if(!analyser)return;
    const hz=audio.sampleRate/analyser.fftSize;
    spectrumBands.forEach(([name],i)=>{
      const b=bands[i];
      const lo=options[name+"Lo"],hi=options[name+"Hi"];
      const first=Math.max(1,Math.round(lo/hz));
      const end=Math.min(bins.length,Math.max(first+1,Math.round(hi/hz)));
      if(first===b.first&&end===b.end)return;
      Object.assign(b,{first,end,peak:.014,fast:0,slow:0,level:0,kick:0,previous:0,hit:-Infinity});
      if(i===gridBand)waves.length=0;
    });
  }
  const smooth=(x,y,dt,tau)=>x+(y-x)*(-Math.expm1(-dt/tau));
  function sample(now,dt,gridAmount){
    analyser.getFloatFrequencyData(bins);
    for(const b of bands){
      let power=0;
      for(let j=b.first;j<b.end;j++)power+=10**(bins[j]/10);
      const energy=Math.sqrt(power);
      // A slow peak follower adapts to mastering. A floor rejects silence.
      b.peak=Math.max(.003,energy,b.peak*Math.exp(-dt/3));
      const value=clamp((energy-.00045)/b.peak,0,1);
      b.fast=smooth(b.fast,value,dt,.018);
      b.slow=smooth(b.slow,value,dt,.19);
      const attack=b.fast-b.slow;
      if(attack>.135 && b.fast>.22 && now-b.hit>.155 && attack>b.previous+.008){
        b.kick=Math.min(1,attack*1.9);
        b.hit=now;
        if(b===bands[gridBand]&&gridAmount){
          waves.push({start:now,strength:b.kick});
          if(waves.length>7)waves.shift();
        }
      }
      b.previous=attack;
      b.level=smooth(b.level,value,dt,value>b.level?.033:.16);
    }
  }
  function update(time,home,vr=null,boost=1){
    const intensity=vr?vr.response*boost:options.intensity;
    const amounts=vr||options;
    if((!vr&&!home&&infinite)||!options.reactive||!intensity||
       !url||music.paused||music.ended||music.readyState<2||options.muted||!options.music||
       !audio||audio.state!=="running"){
      if(live)reset();
      return false;
    }
    const now=time*.001;
    if(track!==url||now-last>.5||now<last){reset();track=url}
    attach();
    if(!analyser)return false;
    if(gridBand!==options.gridBand||!amounts.grid){waves.length=0;gridBand=options.gridBand}
    const dt=live?Math.min(.1,now-last):1/60;
    live=true;last=now;
    if(now-sampled>=1/90){
      sample(now,Math.min(.04,now-sampled),amounts.grid);sampled=now;
    }
    while(waves.length&&now-waves[0].start>1.12)waves.shift();
    for(const key in signals){
      const b=bands[options[key+"Band"]];
      // Unit impulse response of a damped spring. First crest at ~55 ms.
      const age=now-b.hit;
      const impact=age<.5?b.kick*1.95*Math.exp(-12*age)*Math.sin(23*age):0;
      const gain=intensity*amounts[key]/10000;
      signals[key]=clamp((b.level*.42+impact)*gain,-.2,home?2:1.5);
    }
    return true;
  }
  return {retune,musicBus,update,volume,signals,waves,reset};
})();

