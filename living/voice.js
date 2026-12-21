(function(root){
  "use strict";
  let context,ready,live,microphone,ticket=0;
  async function graph(){
    context ||= new AudioContext();
    await context.resume();
    ready ||= context.audioWorklet.addModule("./living/viseme-worklet.js");
    await ready;
    return new AudioWorkletNode(context,"desk-articulation",{outputChannelCount:[1]});
  }
  function stop(){
    const current=live;live=null;current?.stop();
  }
  async function monitor(enabled){
    const id=++ticket;
    microphone?.();microphone=null;
    if(!enabled)return;
    const meter=await graph();
    const stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true}});
    const input=context.createMediaStreamSource(stream),mute=context.createGain();
    mute.gain.value=0;
    const close=()=>{
      stream.getTracks().forEach(t=>t.stop());meter.port.close();input.disconnect();meter.disconnect();mute.disconnect();
    };
    if(ticket!==id)return close();
    microphone=close;
    let speech=0;
    meter.port.onmessage=({data})=>{
      speech=data.rms>.025?speech+1:0;
      if(speech>=3&&live)stop();
    };
    input.connect(meter).connect(mute).connect(context.destination);
  }
  function play(agent,source,status=()=>{}){
    stop();
    const abort=new AbortController(),nodes=new Set();
    let meter,player;
    const audio=live={busy:true,started:false,measured:true,beat:0,stop(){
      if(!audio.busy)return;
      audio.busy=false;audio.started=false;abort.abort();
      if(live===audio){live=null;}
      agent.viseme=null;
      player?.pause();
      for(const n of nodes){n.disconnect();n.stop?.();}
      nodes.clear();meter?.port.close();meter?.disconnect();
    }};
    (async()=>{
      meter=await graph();
      if(!audio.busy){meter.port.close();return;}
      meter.connect(context.destination);
      meter.port.onmessage=({data})=>{if(audio.busy)agent.viseme=data;};
      if(source.url){
        player=new Audio();player.crossOrigin="anonymous";player.src=source.url;
        player.onended=()=>audio.stop();player.onerror=()=>{audio.stop();status("Voice file unavailable");};
        const input=context.createMediaElementSource(player);nodes.add(input);input.connect(meter);
        await player.play();
        if(audio.busy){audio.started=true;status("Local voice");}
        return;
      }
      const response=await fetch("/speech",{method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({text:source.text}),signal:abort.signal});
      if(!response.ok||response.headers.get("X-PCM-Rate")!=="24000")throw Error("Local TTS unavailable");
      const reader=response.body.getReader();
      let when=context.currentTime+.035,left=null,done=false;
      while(audio.busy){
        const chunk=await reader.read();
        if(chunk.done)break;
        let bytes=chunk.value;
        if(left!==null){const merged=new Uint8Array(bytes.length+1);merged[0]=left;merged.set(bytes,1);bytes=merged;}
        left=bytes.length%2?bytes.at(-1):null;
        if(bytes.length<2)continue;
        const pcm=new DataView(bytes.buffer,bytes.byteOffset,bytes.length);
        const buf=context.createBuffer(1,bytes.length>>1,24000),data=buf.getChannelData(0);
        for(let i=0;i<data.length;i++)data[i]=pcm.getInt16(2*i,true)/32768;
        const n=context.createBufferSource();nodes.add(n);n.buffer=buf;n.connect(meter);
        n.onended=()=>{n.disconnect();nodes.delete(n);if(done&&!nodes.size)audio.stop();};
        when=Math.max(context.currentTime,when);n.start(when);when+=buf.duration;
        if(!audio.started){audio.started=true;status("Speaking locally");}
      }
      done=true;if(!nodes.size)audio.stop();
    })().catch(()=>{if(audio.busy){audio.stop();status("Audio unavailable · check local server and worklet");}});
    return audio;
  }
  root.DeskVoice={play,monitor,stop,get active(){return !!live;}};
})(globalThis);
