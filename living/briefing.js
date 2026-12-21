// Presentation only. One clock drives every participant in a confirmed finding.
(function(root){
  "use strict";
  const pulse=(t,start,length)=>{
    const u=(t-start)/length;
    return u<=0||u>=1?0:Math.sin(Math.PI*u)**2;
  };
  const decay=(dt,h)=>Math.pow(2,-dt/h);
  // Two hand-tuned radial basis functions for presentation poses. Distance
  // from neutral gates residuals so clearing history restores the bind pose.
  function correct(s){
    const strength=Math.min(1,2*(s.p*s.p+s.a*s.a+s.d*s.d));
    const risk=Math.exp(-4*((s.p+.44)**2+(s.a-.86)**2+(s.d-.65)**2));
    const report=Math.exp(-4*((s.p-.36)**2+(s.a-.42)**2+(s.d-.65)**2));
    s.brow=strength*(.0012*report-.0011*risk);
    s.lid=strength*(.0007*risk+.0002*report);
  }
  function create(agents){
    const history=[],pending=[];
    const actors=new Map(agents.map((a,i)=>{
      a.response={slot:i,brow:0,lid:0,peer:null,nod:0,emphasis:0,mouth:0,p:0,a:0,d:0};
      return [a.id,a];
    }));
    let cue=null,masterFrame=0,voice=null;
    function stop(){
      cue=null;
      pending.length=0;
      masterFrame=0;
      const old=voice;
      voice=null;
      old?.stop();
      for(const {response:s} of agents){
        s.presenting=false;s.peer=null;s.brow=s.lid=0;
        s.nod=s.emphasis=s.mouth=s.p=s.a=s.d=0;
      }
    }
    function begin(row){
      cue=row;
      masterFrame=0;
    }
    function record({id,hop,from,to,finding,kind},quiet=false){
      if(!actors.has(from)||!actors.has(to)||from===to||!finding||
        history.some(r=>r.id===id&&r.hop===hop))return false;
      const row=Object.freeze({id,hop,from,to,finding,kind});
      history.unshift(row);
      if(history.length>32)history.pop();
      if(!quiet){
        if(!cue)begin(row);
        else if(pending.length<4)pending.push(row);
      }
      return true;
    }
    function review(row,audio){
      if(!history.includes(row))return false;
      stop();
      begin(row);
      voice=audio;
      return true;
    }
    function sequence(id){
      const path=history.filter(r=>r.id===id).sort((a,b)=>a.hop-b.hop);
      if(!path.length)return false;
      stop();
      begin(path.shift());
      pending.push(...path);
      return true;
    }
    function step(dt,reduced){
      if(reduced){if(cue)stop();return;}
      if(cue){
        masterFrame+=dt*60;
        if(masterFrame>=180-1e-7 && (!voice?.busy||masterFrame>=600)){
          const old=voice;
          voice=null;
          old?.stop();
          const extra=masterFrame-180;
          begin(pending.shift()||null);
          if(cue&&!old)masterFrame=Math.max(0,extra);
        }
      }
      for(const agent of agents){
        const s=agent.response;
        const speaker=cue?.to===agent.id,sender=cue?.from===agent.id;
        const free=agent.state==="idle"&&!agent.relay&&!agent.relayPending&&!agent.visualReach;
        const peer=actors.get(speaker?cue.from:cue?.to);
        const t=masterFrame-(speaker?0:sender?12:22+4*s.slot);
        const attention=cue&&free&&t>0&&t<160;
        s.presenting=free&&speaker;
        s.peer=attention?peer:null;
        const alert=cue?.kind==="risk.alert"||cue?.to==="emerald";
        const gain=!cue?0:speaker?1:sender?.66:.33;
        // Continuous pleasure, arousal and dominance with asymmetric release.
        const k=1-decay(dt,cue?.22:1.1);
        s.p+=k*(gain*(alert?-.44:.36)-s.p);
        s.a+=k*(gain*(alert?.86:.42)-s.a);
        s.d+=k*(gain*(speaker?.65:-.12)-s.d);
        correct(s);
        s.nod=attention ? (speaker?.072:.105)*pulse(t,28,31)
          +.046*pulse(t,65,21)-.024*pulse(t,14,17):0;
        s.emphasis=attention&&speaker ? (pulse(t,8,64)+.58*pulse(t,77,55))*(.75+.4*s.d):0;
        s.mouth=!agent.relay&&!agent.visualReach&&speaker&&voice?.started&&voice.measured?agent.viseme?.open||0:
          !agent.relay&&!agent.visualReach&&speaker&&voice?.started ?
          (.28+.72*pulse(masterFrame-voice.beat,0,13))*(.62+.38*Math.sin(masterFrame*.43)):0;
      }
    }
    return {record,review,sequence,step,stop,clear(){stop();history.length=0;},
      get history(){return history.slice();},get current(){return cue;},get frame(){return masterFrame;}};
  }

  // Require a positively identified local voice. Never allow the browser's default
  // fallback to select a remote synthesizer. Speech requires a direct button tap.
  function speak(env,text,frame,status){
    const synth=env.speechSynthesis;
    const local=synth?.getVoices().find(v=>v.localService===true&&/^en(-|_|$)/i.test(v.lang));
    if(!local||!env.SpeechSynthesisUtterance||synth.pending||synth.speaking)return null;
    const u=new env.SpeechSynthesisUtterance(text);
    u.voice=local;
    u.lang=local.lang;
    let ended=false;
    const audio={started:false,busy:true,beat:0,stop(){
      if(ended)return;
      finish("");
      synth.cancel();
    }};
    function finish(message){
      if(ended)return;
      ended=true;
      audio.busy=audio.started=false;
      status(message);
    }
    u.onstart=()=>{if(!ended){audio.started=true;audio.beat=frame();status("Speaking");}};
    u.onboundary=()=>{if(!ended)audio.beat=frame();};
    u.onend=()=>finish("");
    u.onerror=()=>finish("Audio unavailable");
    try{synth.speak(u);}catch{finish("Audio unavailable");}
    return audio;
  }

  function attach(agents,follow,reduced){
    const group=create(agents);
    const el=id=>document.getElementById(id);
    const panel=el("briefing"),list=el("reports"),caption=el("briefCaption");
    const actor=id=>agents.find(a=>a.id===id);
    let status="",shown="",last=null,tour=null;
    function draw(){
      const row=last=group.current;
      if(tour){
        if(row?.id===tour)follow(actor(row.to));
        else tour=null;
      }
      const line=row?actor(row.to).name+" · "+row.finding+(status?" · "+status:""):"";
      if(shown!==line){
        shown=line;
        caption.textContent=line;
        caption.hidden=!line;
      }
    }
    function render(){
      list.replaceChildren();
      const rows=group.history;
      el("forgetBrief").disabled=!rows.length;
      if(!rows.length)list.textContent="Run Team relay to collect findings here.";
      const visited=new Set();
      for(const row of rows){
        const card=document.createElement("article");
        const title=document.createElement("small"),body=document.createElement("strong");
        const speaker=actor(row.to);
        title.textContent=row.id+"   /   "+row.hop+"   ·   "+actor(row.from).name+" → "+speaker.name;
        body.textContent=row.finding;
        card.append(title,body);
        for(const aloud of [false,true]){
          const button=document.createElement("button");
          button.className="btn";
          button.textContent=aloud?"Read aloud":"Review";
          button.disabled=reduced();
          button.onclick=()=>{
            if(reduced())return;
            group.stop();
            status="";
            const text=speaker.name+". "+row.finding,update=v=>{status=v;draw();};
            const audio=!aloud?null:root.deskLocalSpeech?
              root.DeskVoice.play(speaker,{text},update):speak(root,text,()=>group.frame,update);
            if(aloud&&!audio)status="Text only";
            if(!group.review(row,audio)){audio?.stop();return;}
            panel.close();
            follow(speaker);
            draw();
          };
          card.append(button);
        }
        if(!visited.has(row.id)&&rows.some(r=>r!==row&&r.id===row.id)){
          const all=document.createElement("button");
          all.className="btn";
          all.textContent="Review relay";
          all.disabled=reduced();
          all.onclick=()=>{
            if(reduced()||!group.sequence(row.id))return;
            status="";
            tour=row.id;
            panel.close();
            draw();
          };
          card.append(all);
        }
        visited.add(row.id);
        list.append(card);
      }
    }
    el("openBrief").onclick=()=>{render();panel.showModal();};
    el("forgetBrief").onclick=()=>{group.clear();draw();render();};
    return {
      record(row,quiet){
        if(!group.current)status="";
        if(group.record(row,quiet)&&panel.open)render();
      },
      step(dt,less){
        group.step(dt,less);
        if(last!==group.current){status="";draw();}
      },
      stop(){group.stop();status="";draw();if(panel.open)render();}
    };
  }
  root.DeskBriefing={create,speak,attach};
})(globalThis);
