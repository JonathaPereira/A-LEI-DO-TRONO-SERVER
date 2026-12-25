// Mono 48 kHz microphone processing; 128-sample Web Audio blocks -> 480-sample RNNoise frames.
import {Rnnoise} from './runtime.js';
let runtimePromise;
function runtime(binary){
  if(!runtimePromise)runtimePromise=Rnnoise.loadBinary(binary).catch(error=>{runtimePromise=null;throw error;});
  return runtimePromise;
}
// 2nd-order Butterworth 80 Hz high-pass at 48 kHz (removes desk rumble/plosives before RNNoise).
const HP_B0=0.992636619,HP_B1=-1.985273238,HP_B2=0.992636619,HP_A1=-1.985218625,HP_A2=0.985327851;
function clampSensitivity(value){
  const n=Number(value);
  return Number.isFinite(n)?Math.min(100,Math.max(0,Math.round(n))):50;
}
class TronoRnnoiseProcessor extends AudioWorkletProcessor {
  constructor(options){
    super();
    this.stopped=false;this.paused=false;this.state=null;
    this.auto=true;this.sensitivity=50;
    this.frame=new Float32Array(480);this.fill=0;this.energySum=0;
    // RNNoise v0.2 outputs audio delayed by 2 frames (960 samples). Keep phase-matched dry history
    // and VAD/RMS history so gating has 20 ms zero-latency lookahead and timbre blend has 0 phase comb.
    this.dryCur=new Float32Array(480);this.dryPrev1=new Float32Array(480);this.dryPrev2=new Float32Array(480);
    this.hpZ1=0;this.hpZ2=0;this.rnZ1=0;this.rnZ2=0;
    this.vadPrev1=0;this.vadPrev2=0;this.rmsPrev1=0;this.rmsPrev2=0;
    this.noiseFloor=0.001;this.speechRef=0.032;
    this.gateOpen=false;this.holdFrames=0;this.gateGain=0;this.blend=0;
    this.output=new Float32Array(2048);this.read=0;this.write=0;this.available=0;this.priming=512;
    const initCfg=options?.processorOptions?.voiceGate;
    if(initCfg&&typeof initCfg==='object'){
      if(typeof initCfg.auto==='boolean')this.auto=initCfg.auto;
      if(initCfg.sensitivity!==undefined)this.sensitivity=clampSensitivity(initCfg.sensitivity);
    }
    this.port.onmessage=e=>{
      if(e.data==='destroy')this.destroy();
      else if(e.data&&typeof e.data==='object'){
        if(e.data.type==='pause'){
          const next=!!e.data.paused;
          if(this.paused!==next){
            this.paused=next;this.resetBuffers();
          }
        }else if(e.data.type==='config'){
          if(typeof e.data.auto==='boolean')this.auto=e.data.auto;
          if(e.data.sensitivity!==undefined)this.sensitivity=clampSensitivity(e.data.sensitivity);
        }
      }
    };
    runtime(options.processorOptions.wasmBinary).then(module=>{
      if(this.stopped)return;
      if(sampleRate!==48000||module.frameSize!==480)throw new Error('RNNoise requires mono 48 kHz, 480-sample frames.');
      this.state=module.createDenoiseState();this.port.postMessage({type:'ready'});
    }).catch(error=>{if(!this.stopped)this.port.postMessage({type:'error',message:String(error.message||error)});this.destroy();});
  }
  resetBuffers(){
    this.fill=0;this.energySum=0;this.read=0;this.write=0;this.available=0;this.priming=512;
    this.hpZ1=0;this.hpZ2=0;this.rnZ1=0;this.rnZ2=0;
    this.vadPrev1=0;this.vadPrev2=0;this.rmsPrev1=0;this.rmsPrev2=0;
    this.gateOpen=false;this.holdFrames=0;this.gateGain=0;this.blend=0;
    this.dryCur.fill(0);this.dryPrev1.fill(0);this.dryPrev2.fill(0);
  }
  destroy(){this.stopped=true;this.state?.destroy();this.state=null;}
  process(inputs,outputs){
    if(this.stopped)return false;const input=inputs[0]?.[0],output=outputs[0]?.[0];
    if(!this.state||!input||!output)return true;
    if(this.paused){output.fill(0);return true;}
    try{
      for(let s=0;s<input.length;s++){
        const raw=input[s];
        const hp=HP_B0*raw+this.hpZ1;
        this.hpZ1=HP_B1*raw-HP_A1*hp+this.hpZ2;
        this.hpZ2=HP_B2*raw-HP_A2*hp;
        const clamped=hp>1?1:hp<-1?-1:hp;
        const dryMatched=clamped+this.rnZ1;
        this.rnZ1=this.rnZ2-2*clamped+1.99599*dryMatched;
        this.rnZ2=clamped-0.996*dryMatched;
        const idx=this.fill++;
        this.dryCur[idx]=dryMatched;
        this.energySum+=clamped*clamped;
        this.frame[idx]=clamped*32767;
        if(this.fill===480){
          const rmsNow=Math.sqrt(this.energySum/480);
          this.energySum=0;this.fill=0;
          const rawVad=this.state.processFrame(this.frame);
          const vadNow=typeof rawVad==='number'&&Number.isFinite(rawVad)?Math.min(1,Math.max(0,rawVad)):1;
          if(vadNow<0.22){
            const rate=rmsNow<this.noiseFloor?0.14:0.018;
            this.noiseFloor+=rate*(Math.min(0.04,rmsNow)-this.noiseFloor);
          }else if(rmsNow<this.noiseFloor){
            this.noiseFloor+=0.08*(rmsNow-this.noiseFloor);
          }
          if(this.noiseFloor<0.0003)this.noiseFloor=0.0003;
          else if(this.noiseFloor>0.04)this.noiseFloor=0.04;

          let openRms,openVad;
          if(this.auto){
            openRms=Math.max(0.0032,Math.min(0.014,this.noiseFloor*1.6),this.speechRef*0.28);
            openVad=0.48;
            if(vadNow>0.8&&rmsNow>=openRms){
              const rate=rmsNow>this.speechRef?0.24:0.025;
              this.speechRef+=rate*(rmsNow-this.speechRef);
            }else{
              this.speechRef*=0.9992;
            }
            if(this.speechRef<0.016)this.speechRef=0.016;
            else if(this.speechRef>0.28)this.speechRef=0.28;
          }else{
            const norm=this.sensitivity/100;
            openRms=0.00035*Math.pow(160,norm);
            openVad=0.08+0.64*norm;
          }
          const keepRms=openRms*0.44;
          const keepVad=Math.max(0.08,openVad-0.22);

          const vadAligned=this.vadPrev2;
          const rmsAligned=this.rmsPrev2;
          const vadPeak=Math.max(vadAligned,this.vadPrev1*0.95,vadNow*0.9);
          const rmsPeak=Math.max(rmsAligned,this.rmsPrev1,rmsNow);

          if(!this.gateOpen){
            if((rmsPeak>=openRms&&vadPeak>=openVad)||(rmsPeak>=openRms*1.85&&vadPeak>=openVad*0.65)){
              this.gateOpen=true;
              this.holdFrames=24;
            }
          }else{
            if(rmsPeak>=keepRms&&vadPeak>=keepVad){
              this.holdFrames=24;
            }else if(this.holdFrames>0){
              this.holdFrames--;
            }else{
              this.gateOpen=false;
            }
          }

          const targetGate=this.gateOpen?1:0;
          let targetBlend=0;
          if(this.gateOpen&&vadAligned>0.58){
            const snrWeight=Math.min(1,Math.max(0,(rmsAligned/Math.max(0.0012,this.noiseFloor*3.8)-1)*0.45));
            const vadWeight=Math.min(1,(vadAligned-0.58)/0.32);
            targetBlend=0.18*snrWeight*vadWeight;
          }

          const gateStep=targetGate>this.gateGain?0.009:0.00045;
          const dryBuf=this.dryPrev2;
          for(let k=0;k<480;k++){
            this.gateGain+=(targetGate-this.gateGain)*gateStep;
            this.blend+=(targetBlend-this.blend)*0.004;
            const clean=this.frame[k]/32767;
            const mixed=clean*(1-this.blend)+dryBuf[k]*this.blend;
            this.output[this.write]=mixed*this.gateGain;
            this.write=(this.write+1)%2048;
            this.available++;
          }

          const recycled=this.dryPrev2;
          this.dryPrev2=this.dryPrev1;
          this.dryPrev1=this.dryCur;
          this.dryCur=recycled;
          this.vadPrev2=this.vadPrev1;this.vadPrev1=vadNow;
          this.rmsPrev2=this.rmsPrev1;this.rmsPrev1=rmsNow;
        }
      }
      for(let i=0;i<output.length;i++){
        if(this.priming>0){this.priming--;output[i]=0;}
        else if(this.available>0){output[i]=this.output[this.read];this.read=(this.read+1)%2048;this.available--;}
        else output[i]=0;
      }
      return true;
    }catch(error){this.port.postMessage({type:'error',message:String(error.message||error)});this.destroy();return false;}
  }
}
registerProcessor('trono-rnnoise',TronoRnnoiseProcessor);
