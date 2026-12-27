(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.AbyssSound=api;})(typeof globalThis!=='undefined'?globalThis:this,function(){
  'use strict';
  const clamp=v=>Math.max(0,Math.min(1,Number(v)||0));
  const SFX_MANIFEST={
    fireWhoosh:'assets/v6/sfx/fire-whoosh.mp3',
    fireBurn:'assets/v6/sfx/fire-burn.mp3',
    lightningStrike:'assets/v6/sfx/lightning-strike.mp3',
    lightningZap:'assets/v6/sfx/lightning-zap.mp3',
    frostShatter:'assets/v6/sfx/frost-shatter.mp3',
    poisonHiss:'assets/v6/sfx/poison-hiss.mp3',
    arcaneCast:'assets/v6/sfx/arcane-cast.mp3',
    bladeSwing:'assets/v6/sfx/blade-swing.mp3',
    hammerSwing:'assets/v6/sfx/hammer-swing.mp3',
    bowRelease:'assets/v6/sfx/bow-release.mp3',
    impactFlesh:'assets/v6/sfx/impact-flesh.mp3',
    impactCrit:'assets/v6/sfx/impact-crit.mp3',
    impactMetal:'assets/v6/sfx/impact-metal.mp3',
    dashWhoosh:'assets/v6/sfx/dash-whoosh.mp3',
    perfectDodge:'assets/v6/sfx/perfect-dodge.mp3',
    staggerBreak:'assets/v6/sfx/stagger-break.mp3',
    reactionBoom:'assets/v6/sfx/reaction-boom.mp3',
    overdriveRoar:'assets/v6/sfx/overdrive-roar.mp3',
    bossRoar:'assets/v6/sfx/boss-roar.mp3',
    stepStone:'assets/v6/sfx/step-stone.mp3',
    stepWater:'assets/v6/sfx/step-water.mp3',
    puzzleChime:'assets/v6/sfx/puzzle-chime.mp3',
    gateOpen:'assets/v6/sfx/gate-open.mp3',
    relicPickup:'assets/v6/sfx/relic-pickup.mp3'
  };

  class Soundscape {
    constructor({enabled=true,music=.34,effects=.65,master=.7}={}){
      this.enabled=enabled;
      this.musicLevel=clamp(music);
      this.effectsLevel=clamp(effects);
      this.master=clamp(master);
      this.ctx=null;
      this.tracks={};
      this.pains=[];
      this.buffers={};
      this.loadingBuffers=false;
      this.cooldowns={};
      this.current='forest';
      this.inTunnel=false;
      this.paused=false;
      this.hidden=false;
      this.sources=new Set();
      this.initialized=false;
    }
    media(path,loop=false){
      try{if(typeof Audio==='undefined')return null;const a=new Audio(path);a.preload='auto';a.loop=loop;a.volume=0;return a;}catch{return null;}
    }
    async loadSfxBuffers(){
      if(!this.ctx||this.loadingBuffers||typeof fetch!=='function')return;
      this.loadingBuffers=true;
      const entries=Object.entries(SFX_MANIFEST);
      await Promise.all(entries.map(async([key,url])=>{
        if(this.buffers[key])return;
        try{
          const res=await fetch(url);
          if(!res.ok)return;
          const arr=await res.arrayBuffer();
          this.buffers[key]=await this.ctx.decodeAudioData(arr.slice(0));
        }catch{}
      }));
    }
    async enable(){
      this.enabled=true;
      try{
        if(!this.ctx){
          const C=typeof window!=='undefined'&&(window.AudioContext||window.webkitAudioContext);
          if(C){
            this.ctx=new C();
            this.bus=this.ctx.createGain();
            this.bus.connect(this.ctx.destination);
            this.delay=this.ctx.createDelay(.6);
            this.delay.delayTime.value=.16;
            this.wet=this.ctx.createGain();
            this.wet.gain.value=.12;
            this.bus.connect(this.delay);
            this.delay.connect(this.wet);
            this.wet.connect(this.ctx.destination);
            this.bus.gain.value=this.effectsLevel*this.master;
            this.noiseBuffer=this.ctx.createBuffer(1,this.ctx.sampleRate,this.ctx.sampleRate);
            const data=this.noiseBuffer.getChannelData(0);
            let b0=0,b1=0,b2=0;
            for(let i=0;i<data.length;i++){
              const w=Math.random()*2-1;
              b0=.997*b0+w*.029;b1=.985*b1+w*.032;b2=.95*b2+w*.048;
              data[i]=clamp((b0+b1+b2+w*.18)*1.4)*2-1;
            }
          }
        }
        if(!this.initialized){
          for(const key of ['forest','crypt','forge','boss'])this.tracks[key]=this.media('assets/v5/audio/music-'+key+'.mp3',true);
          for(let i=1;i<=3;i++)this.pains.push(this.media('assets/v5/audio/pain-'+i+'.mp3'));
          this.initialized=true;
        }
        if(this.bus)this.bus.gain.value=this.effectsLevel*this.master;
        if(this.ctx?.state==='suspended')await this.ctx.resume();
        void this.loadSfxBuffers();
        const track=this.tracks[this.current];
        if(track&&!this.hidden)Promise.resolve(track.play()).catch(()=>{});
        return !!(this.ctx||track);
      }catch{return false;}
    }
    mute(){
      this.enabled=false;
      for(const a of Object.values(this.tracks))a?.pause();
      for(const a of this.pains)a?.pause();
      if(this.bus)this.bus.gain.value=0;
    }
    levels(music,effects,master=this.master){
      this.musicLevel=clamp(music);this.effectsLevel=clamp(effects);this.master=clamp(master);
      if(this.bus)this.bus.gain.value=this.enabled?this.effectsLevel*this.master:0;
    }
    scene(biome=0,boss=false,tunnel=false){
      this.inTunnel=!!tunnel;
      if(this.wet&&this.delay){
        this.wet.gain.value=tunnel?.28:.12;
        this.delay.delayTime.value=tunnel?.24:.15;
      }
      const key=boss?'boss':tunnel||biome===1?'crypt':biome===2?'forge':'forest';
      if(this.current===key)return;
      this.current=key;
      if(this.enabled&&!this.hidden){
        const a=this.tracks[key];
        if(a){a.currentTime=0;Promise.resolve(a.play()).catch(()=>{});}
      }
    }
    tick(dt,{paused=false,hidden=false}={}){
      this.paused=paused;
      if(hidden!==this.hidden){
        this.hidden=hidden;
        if(hidden)for(const a of Object.values(this.tracks))a?.pause();
        else if(this.enabled)Promise.resolve(this.tracks[this.current]?.play()).catch(()=>{});
      }
      for(const [key,a] of Object.entries(this.tracks)){
        if(!a)continue;
        const target=this.enabled&&!hidden&&key===this.current?this.master*this.musicLevel*(paused?.3:1):0;
        a.volume=clamp(a.volume+(target-a.volume)*Math.min(1,dt*2.8));
        if(a.volume<.002&&key!==this.current&&!a.paused)a.pause();
      }
    }
    ready(key,gap=.055){
      if(!this.enabled||!this.ctx||this.ctx.state==='suspended'||this.hidden)return false;
      const t=this.ctx.currentTime;
      if((this.cooldowns[key]||0)>t||this.sources.size>34)return false;
      this.cooldowns[key]=t+gap;
      return true;
    }
    attach(source,gain,pan=0){
      const c=this.ctx;
      source.connect(gain);
      if(c.createStereoPanner){
        const p=c.createStereoPanner();
        p.pan.value=Math.max(-1,Math.min(1,pan));
        gain.connect(p);
        p.connect(this.bus);
      }else gain.connect(this.bus);
      this.sources.add(source);
      const cleanup=()=>{this.sources.delete(source);try{source.disconnect();gain.disconnect();}catch{}};
      source.onended=cleanup;
      return cleanup;
    }
    playSample(key,{volume=.6,rate=1,jitter=.06,pan=0,delay=0}={}){
      const c=this.ctx,buf=this.buffers[key];
      if(!c||!buf)return false;
      const src=c.createBufferSource();
      src.buffer=buf;
      const r=Math.max(.55,Math.min(1.65,rate+(Math.random()*2-1)*jitter));
      src.playbackRate.value=r;
      const gain=c.createGain();
      gain.gain.value=clamp(volume);
      this.attach(src,gain,pan);
      src.start(c.currentTime+delay);
      return true;
    }
    noiseFallback(duration=.14,frequency=800,volume=.12,type='bandpass',pan=0){
      const c=this.ctx;if(!c||!this.noiseBuffer)return;
      const t=c.currentTime,source=c.createBufferSource(),filter=c.createBiquadFilter(),gain=c.createGain();
      source.buffer=this.noiseBuffer;filter.type=type;
      filter.frequency.setValueAtTime(frequency,t);
      filter.frequency.exponentialRampToValueAtTime(Math.max(70,frequency*.5),t+duration);
      filter.Q.value=.8;source.connect(filter);
      gain.gain.setValueAtTime(volume,t);gain.gain.exponentialRampToValueAtTime(.001,t+duration);
      const cleanup=this.attach(filter,gain,pan);
      source.onended=()=>{try{source.disconnect();}catch{}cleanup();};
      source.start(t,Math.random()*.35,duration);
    }
    element(kind,heavy=false){
      if(!this.ready('element-'+kind,heavy?.08:.09))return;
      const vol=heavy?.78:.48;
      if(kind==='fire'){
        if(!this.playSample(heavy?'fireWhoosh':'fireBurn',{volume:vol,rate:heavy?.96:1.04,jitter:.09}))
          this.noiseFallback(heavy?.42:.22,380,heavy?.24:.14,'lowpass');
      }else if(kind==='frost'){
        if(!this.playSample('frostShatter',{volume:vol,rate:heavy?.94:1.06,jitter:.08}))
          this.noiseFallback(.25,2600,heavy?.2:.12,'highpass');
      }else if(kind==='lightning'){
        if(!this.playSample(heavy?'lightningStrike':'lightningZap',{volume:heavy?.86:.56,rate:heavy?.95:1.05,jitter:.08}))
          this.noiseFallback(heavy?.35:.14,2200,heavy?.24:.15,'bandpass');
      }else if(kind==='poison'||kind==='web'){
        if(!this.playSample('poisonHiss',{volume:vol*.9,rate:heavy?.92:1.05,jitter:.09}))
          this.noiseFallback(.24,1400,.14,'bandpass');
      }else{
        if(!this.playSample('arcaneCast',{volume:vol*.85,rate:heavy?.94:1.08,jitter:.07}))
          this.noiseFallback(.2,1200,.12,'bandpass');
      }
    }
    pain(){
      if(!this.enabled||this.hidden)return;
      const a=this.pains[Math.floor(Math.random()*this.pains.length)];
      if(a){a.volume=this.master*this.effectsLevel*.75;a.currentTime=0;Promise.resolve(a.play()).catch(()=>{});}
    }
    event(event){
      const type=event.type;
      if(type==='impact'){
        if(!this.ready('hit',.035))return;
        const key=event.kind==='metal'?'impactMetal':event.critical?'impactCrit':'impactFlesh';
        if(!this.playSample(key,{volume:event.critical?.75:.52,jitter:.08}))
          this.noiseFallback(.08,event.kind==='metal'?1800:520,.16);
        if(event.kind&&!['physical','echo','metal'].includes(event.kind))this.element(event.kind,!!event.critical);
      }else if(type==='hurt'){
        if(!this.ready('hurt',.35))return;
        this.playSample('impactFlesh',{volume:.74,rate:.78,jitter:.05});
        this.pain();
        if(event.kind&&event.kind!=='physical')this.element(event.kind,false);
      }else if(type==='attack'){
        if(!this.ready('swing',.055))return;
        const key=event.weapon==='hammer'?'hammerSwing':event.weapon==='bow'?'bowRelease':event.weapon==='staff'?'arcaneCast':'bladeSwing';
        if(!this.playSample(key,{volume:event.weapon==='hammer'?.66:.48,rate:1+(event.combo||0)*.04,jitter:.07}))
          this.noiseFallback(.14,900,.1);
      }else if(type==='release'){
        if(!this.ready('release',.055))return;
        if(event.weapon==='bow')this.playSample('bowRelease',{volume:event.super?.78:.56,rate:event.super?.88:1.04});
        else this.element(event.element||'arcane',!!event.super);
      }else if(type==='cast'){
        if(!this.ready('cast',.14))return;
        this.playSample('arcaneCast',{volume:.5,rate:.92});
      }else if(type==='status'){
        this.element(event.element,false);
      }else if(type==='skill'){
        this.element(event.element||'arcane',true);
      }else if(type==='step'){
        if(!this.ready('step',.14))return;
        const wet=event.terrain==='water'||event.terrain==='mud';
        this.playSample(wet?'stepWater':'stepStone',{volume:.24,rate:this.inTunnel?.9:1.02,jitter:.12});
      }else if(type==='land'||type==='headbump'){
        if(!this.ready(type,.1))return;
        this.playSample('stepStone',{volume:.42,rate:.72,jitter:.08});
      }else if(type==='dash'){
        if(this.ready('dash',.14))this.playSample('dashWhoosh',{volume:.52,jitter:.08});
      }else if(type==='shieldblock'){
        if(this.ready('shieldblock',.12))this.playSample('impactMetal',{volume:.64,rate:1.18,jitter:.06});
      }else if(type==='shieldbreak'){
        if(this.ready('shieldbreak',.18))this.playSample('staggerBreak',{volume:.76,rate:1.25,jitter:.04});
      }else if(type==='shieldfull'){
        if(this.ready('shieldfull',.3))this.playSample('puzzleChime',{volume:.42,rate:1.28,jitter:.03});
      }else if(type==='swordmagic'){
        if(this.ready('swordmagic',.08)){
          this.playSample('bladeSwing',{volume:.46,rate:1.22,jitter:.06});
          this.element(event.element||'arcane',event.kind==='pillars');
        }
      }else if(type==='perfectdodge'){
        if(this.ready('perfectdodge',.15))this.playSample('perfectDodge',{volume:.8,jitter:.03});
      }else if(type==='reaction'){
        if(this.ready('reaction',.12)){
          this.playSample('reactionBoom',{volume:.82,jitter:.05});
          if(event.kind==='thermal'||event.kind==='combustion')this.playSample('fireWhoosh',{volume:.55,delay:.03});
          else this.playSample('lightningStrike',{volume:.62,delay:.02});
        }
      }else if(type==='stagger'){
        if(this.ready('stagger',.15))this.playSample('staggerBreak',{volume:.82,jitter:.04});
      }else if(type==='overdrive'){
        if(this.ready('overdrive',.25))this.playSample('overdriveRoar',{volume:.84,jitter:.02});
      }else if(type==='rankup'){
        if(this.ready('rankup',.18))this.playSample('puzzleChime',{volume:.44,rate:1.18,jitter:.04});
      }else if(type==='orb'){
        if(this.ready('orb',.05))this.playSample('relicPickup',{volume:.2,rate:Math.min(1.5,1.08+(event.combo||0)*.015),jitter:.04});
      }else if(type==='bossphase'){
        if(this.ready('bossphase',.3))this.playSample('bossRoar',{volume:.9,rate:.92,jitter:.03});
      }else if(type==='bossattack'){
        if(this.ready('bossattack',.2))this.playSample('bossRoar',{volume:.58,rate:1.12,jitter:.07});
      }else if(type==='telegraph'){
        if(this.ready('warning',.18))this.playSample('hammerSwing',{volume:.26,rate:.72,jitter:.06});
      }else if(type==='brazier'){
        if(this.ready('brazier',.12)){this.playSample('fireWhoosh',{volume:.62,rate:1.08});this.playSample('puzzleChime',{volume:.46,rate:.96,delay:.05});}
      }else if(type==='puzzle'){
        if(this.ready('puzzle',.18)){this.playSample('puzzleChime',{volume:.74,rate:1.05});this.playSample('gateOpen',{volume:.7,delay:.12});}
      }else if(type==='gate'||type==='underground'){
        if(this.ready('gate',.2))this.playSample('gateOpen',{volume:.68,rate:type==='underground'?.88:1});
      }else if(type==='stormstrike'){
        if(this.ready('stormstrike',.14))this.playSample('lightningStrike',{volume:.72,jitter:.08});
      }else if(['chosen','relic','breakable','bosskill','clear','end'].includes(type)){
        if(!this.ready('reward',.15))return;
        if(type==='bosskill')this.playSample('overdriveRoar',{volume:.78,rate:.9});
        else if(type==='breakable')this.playSample('staggerBreak',{volume:.62,rate:1.12});
        else this.playSample('relicPickup',{volume:.66,rate:type==='clear'?1.06:1});
      }
    }
  }
  return {Soundscape,SFX_MANIFEST};
});
