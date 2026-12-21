// A 20 ms Hann window feeds a pre-emphasized Goertzel bank. The worklet
// emits bounded articulation controls, never recorded microphone samples.
(function(root){
  function analyzer(rate){
    const n=Math.round(rate*.020),samples=new Float32Array(n);
    const window=Float32Array.from(samples,(_,i)=>.5-.5*Math.cos(2*Math.PI*i/(n-1)));
    const bins=[250,350,450,550,650,750,850,950,1100,1300,1500,1700,1900,2100,2300,2500,2800,3300,4200,5300];
    const coef=bins.map(f=>2*Math.cos(2*Math.PI*f/rate));
    let last=0,count=0,power=0,hold=0,open=0,round=0,spread=0;
    return (channel,emit)=>{
      for(let i=0;i<channel.length;i++){
        const x=channel[i];
        power+=x*x;samples[count]=(x-.93*last)*window[count];last=x;
        if(++count!==n)continue;
        const rms=Math.sqrt(power/n);power=count=0;
        hold=rms>.014?5:Math.max(0,hold-1);
        let low=0,mid=0,high=0,f1=0,f2=0;
        if(rms>.004)for(let k=0;k<bins.length;k++){
          let a=0,b=0;
          for(let j=0;j<n;j++){const y=samples[j]+coef[k]*a-b;b=a;a=y;}
          const e=a*a+b*b-coef[k]*a*b;
          if(k<8){if(e>low){low=e;f1=bins[k];}}
          else if(k<17){if(e>mid){mid=e;f2=bins[k];}}
          else high=Math.max(high,e);
        }
        const energy=Math.min(1,rms*15),hiss=high>2*(low+mid);
        const shape=energy*(hiss?.13:Math.min(1,.16+f1/1050));
        open+=.58*(shape-open);
        round+=.46*((!hiss&&f2&&f2<1550?energy:0)-round);
        spread+=.46*((!hiss&&f2>=1900?energy:0)-spread);
        emit({rms,active:hold>0,open,round,spread,f1,f2,
          viseme:!hold?"rest":hiss?"SS":round>.25?"OU":spread>.25?"EE":"AA"});
      }
    };
  }
  if(typeof module!=="undefined")module.exports={analyzer};
  if(typeof registerProcessor==="function"){
    class Meter extends AudioWorkletProcessor{
      constructor(){super();this.ingest=analyzer(sampleRate);this.emit=v=>this.port.postMessage(v);}
      process(inputs,outputs){
        const ch=inputs[0]?.[0];
        if(ch){outputs[0][0].set(ch);this.ingest(ch,this.emit);}
        return true;
      }
    }
    registerProcessor("desk-articulation",Meter);
  }
})(globalThis);
