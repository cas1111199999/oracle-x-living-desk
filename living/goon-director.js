// Goon Mode & Local Director orchestrator:
// - Staged outfit/variant progression (standard -> skimpy -> lingerie -> seminude -> nude)
// - Layered submesh stripping (cloth_layer_1/2/3_*) + morph peel + wardrobe swap + instant restore
// - Local hero voice-pack playback trigger + jaw envelope sync
// - Optional local WebSocket Director client (ws://localhost:8765/director) with offline no-op
(function (root) {
  "use strict";

  const STAGES = Object.freeze(["standard", "skimpy", "lingerie", "seminude", "nude"]);
  const LAYER_PATTERNS = Object.freeze([
    { layer: 1, name: "outerwear", pattern: /cloth_layer_1|coat|jacket|cloak|cape|armor/i },
    { layer: 2, name: "main", pattern: /cloth_layer_2|top|dress|skirt|pants|suit|bodysuit/i },
    { layer: 3, name: "inner", pattern: /cloth_layer_3|lingerie|(?:^|[^a-z])bra(?:$|[^a-z])|panties|underwear/i }
  ]);

  function discoverClothingLayers(meshes) {
    const layers = { 1: [], 2: [], 3: [], 4: [] };
    if (!Array.isArray(meshes)) return layers;
    for (const m of meshes) {
      const name = (m?.name || "")+" "+(m?.material?.name || "");
      const declared=name.match(/cloth_layer_([1-4])(?:[^0-9]|$)/i);
      if(declared){layers[declared[1]].push(m);continue;}
      for (const def of LAYER_PATTERNS) {
        if (def.pattern.test(name)) {
          layers[def.layer].push(m);
          break;
        }
      }
    }
    return layers;
  }

  function create(opts) {
    const {
      agents = [],
      cameraDirector = null,
      swapWardrobe = null,
      onCountdown = null,
      onLog = null
    } = opts || {};

    let active = false;
    let heat = 0;
    let countdown = null;
    let ws = null;
    let wsStatus = "offline";

    const hiddenMeshes = new Map(); // agentId -> Set<mesh>
    const stageByAgent = new Map(agents.map((a) => [a.id, "standard"]));
    const originalLookByAgent = new Map(agents.map((a) => [a.id, a.look || "standard"]));
    const variantMapByAgent = new Map(); // agentId -> { standard, skimpy, lingerie, seminude, nude }
    const voicePacksByHero = new Map(); // heroKey -> [{ title, url, tags }]

    const byId = (id) => agents.find((a) => a.id === id) || null;

    function registerVariants(agentId, stages) {
      if (!byId(agentId) || !stages || typeof stages !== "object") return false;
      const clean = {};
      for (const stage of STAGES) {
        if (typeof stages[stage] === "string" && stages[stage]) clean[stage] = stages[stage];
      }
      variantMapByAgent.set(agentId, clean);
      return true;
    }

    function registerVoicePack(heroKey, entries) {
      if (!heroKey || !Array.isArray(entries)) return false;
      voicePacksByHero.set(heroKey, entries.slice());
      return true;
    }

    function stripLayer(agentId, layerNumber) {
      const agent = byId(agentId);
      if (!agent) return { ok: false, count: 0 };
      const meshes = agent.operator?.asset?.meshes || agent.operator?.meshes || agent.meshes || [];
      const layers = discoverClothingLayers(meshes);
      const targets = layers[layerNumber] || [];
      if (!targets.length) return { ok: false, count: 0 };

      let bucket = hiddenMeshes.get(agentId);
      if (!bucket) {
        bucket = new Map();
        hiddenMeshes.set(agentId, bucket);
      }
      let count = 0;
      for (const m of targets) {
        if(!bucket.has(m))bucket.set(m,m.isEnabled?.(false)??m.isVisible??m.enabled??true);
        if (typeof m.setEnabled === "function") m.setEnabled(false);
        else m.isVisible = false;

        count++;
      }
      heat = Math.min(1, heat + 0.22);
      return { ok: count > 0, count };
    }

    function setStage(agentId, stage) {
      const agent = byId(agentId);
      if (!agent || !STAGES.includes(stage)) return false;
      if(stage==="standard"){restoreAgent(agentId);return true;}
      const variants = variantMapByAgent.get(agentId);
      if (variants && variants[stage] && typeof swapWardrobe === "function") {
        restoreLayers(agentId);
        swapWardrobe(agentId, variants[stage]);
      } else {
        const idx = STAGES.indexOf(stage);
        const available=discoverClothingLayers(agent.operator?.asset?.meshes||agent.operator?.meshes||[]);
        const split=available[4].length>0;
        if(idx===3&&!split)return false;
        if(!available[idx===4&&!split?3:idx].length)return false;
        restoreLayers(agentId);
        if (idx >= 1) stripLayer(agentId, 1);
        if (idx >= 2) stripLayer(agentId, 2);
        if (idx >= 3) stripLayer(agentId, 3);
        if (idx === 4) stripLayer(agentId, 4);
      }
      stageByAgent.set(agentId, stage);
      heat = Math.min(1, Math.max(heat, STAGES.indexOf(stage) * 0.25));
      return true;
    }

    function restoreLayers(agentId) {
      const bucket = hiddenMeshes.get(agentId);
      if (bucket) {
        for (const [m,enabled] of bucket) {
          if(m.isDisposed?.())continue;
          if (typeof m.setEnabled === "function") m.setEnabled(enabled);
          else m.isVisible = enabled;
        }
        bucket.clear();
      }
    }
    function restoreAgent(agentId){
      restoreLayers(agentId);
      const prevLook = originalLookByAgent.get(agentId);
      if (prevLook && typeof swapWardrobe === "function" && stageByAgent.get(agentId) !== "standard") {
        swapWardrobe(agentId, prevLook);
      }
      stageByAgent.set(agentId, "standard");
    }

    function restoreAll() {
      for (const a of agents) restoreAgent(a.id);
      heat = 0;
      countdown = null;
      onCountdown?.(null);
    }

    function enter(optsEnter) {
      if(active)return;
      active = true;
      for (const a of agents) {
        originalLookByAgent.set(a.id, a.look || "standard");
      }
      cameraDirector?.engage(true, optsEnter?.preset || "revealPan");
      onLog?.("Director", "Goon Mode active");
    }

    function exit() {
      active = false;
      disconnect();
      restoreAll();
      cameraDirector?.engage(false);
      onLog?.("Director", "Goon Mode exited · outfits restored");
    }

    function setCountdown(seconds, caption) {
      if (!Number.isFinite(seconds)||seconds>180||!(seconds > 0)) {
        countdown = null;
        onCountdown?.(null);
        return;
      }
      countdown = { remaining: seconds, total: seconds, caption: String(caption || "") };
      onCountdown?.(countdown);
    }

    // Tier 0/1 local command router (executes camera, stage, and countdown intents immediately
    // even when no local AI WebSocket server is running).
    function sendCommand(text, focusedAgentId) {
      const s = String(text || "").trim();
      if (!s) return { handled: false };
      const targetId = focusedAgentId || agents[0]?.id;
      const result = { handled: false, actions: [] };

      if(!/^(say|remember)\s/i.test(s)){
        if (/\b(exit|stop|restore|clothes on|reset)\b/i.test(s)) {
          exit();
          return { handled: true, actions: ["exit"] };
        }
        if (/\b(goon mode|showtime|showcase)\b/i.test(s) && !active) {
          enter();
          result.handled = true;
          result.actions.push("enter");
        }

        const camPreset = cameraDirector?.applyIntent?.(s);
        if (camPreset) {
          result.handled = true;
          result.actions.push("camera:" + camPreset);
        }

        if (targetId) {
          if (/\b(nude|naked|everything off|all off)\b/i.test(s)) {
            setStage(targetId, "nude");
            result.handled = true;
            result.actions.push("stage:nude");
          } else if (/\b(seminude|topless|no top|strip top|take off.*top)\b/i.test(s)) {
            setStage(targetId, "seminude");
            result.handled = true;
            result.actions.push("stage:seminude");
          } else if (/\b(lingerie|bikini|underwear)\b/i.test(s)) {
            setStage(targetId, "lingerie");
            result.handled = true;
            result.actions.push("stage:lingerie");
          } else if (/\b(skimpy|coat off|jacket off|strip|undress)\b/i.test(s)) {
            setStage(targetId, "skimpy");
            result.handled = true;
            result.actions.push("stage:skimpy");
          }
        }

        const timerMatch = s.match(/(\d{1,3})\s*(?:s|sec|second|seconds)/i);
        if (timerMatch) {
          const secs = Math.max(3, Math.min(180, Number(timerMatch[1])));
          setCountdown(secs, "Hold · " + secs + "s");
          result.handled = true;
          result.actions.push("countdown:" + secs);
        }

      }
      if (ws && ws.readyState === 1 && ws.bufferedAmount<65536) {
        try {
          ws.send(JSON.stringify({
            type: "user_utterance",
            text: s,
            focusedOperator: targetId,
            active,
            heat
          }));
          result.forwardedToServer = true;
        } catch {
          // Ignore transient socket send failures; local actions already applied.
        }
      }
      return result;
    }

    function disconnect(){
      if(ws){ws.onmessage=ws.onopen=ws.onerror=ws.onclose=null;ws.close();ws=null;}
      wsStatus="offline";
    }
    function transport(url){
      if(!root.Worker||root.location.protocol==="file:")return new root.WebSocket(url);
      const worker=new Worker("./living/director-worker.js");
      const socket={readyState:0,bufferedAmount:0,send:text=>worker.postMessage({text}),close:()=>worker.terminate()};
      worker.onerror=()=>{socket.readyState=3;socket.onerror?.();worker.terminate();};
      worker.onmessage=({data})=>{
        if(data.status==="connected"){socket.readyState=1;socket.onopen?.();}
        else if(data.status==="offline"){socket.readyState=3;socket.onclose?.();worker.terminate();}
        else{
          socket.onmessage?.(data);
          if(data.ack)worker.postMessage({ack:data.ack});
        }
      };
      const slots=root.crossOriginIsolated?Array.from({length:4},()=>new SharedArrayBuffer(4096)):null;
      const versions=[0,0,0,0],decoder=new TextDecoder();
      // Read only a stable version. Never wait on the rendering thread.
      if(slots)socket.pump=()=>slots.forEach((slot,i)=>{
        const header=new Int32Array(slot,0,2),version=Atomics.load(header,0);
        if(version===versions[i]||version%2)return;
        const copy=new Uint8Array(slot,8,Atomics.load(header,1)).slice();
        if(version!==Atomics.load(header,0))return;
        versions[i]=version;
        socket.onmessage?.({data:decoder.decode(copy)});
      });
      worker.postMessage({url,slots});
      return socket;
    }
    function connect(url = "ws://localhost:8765/director") {
      // Strictly restrict local director connections to loopback origins.
      disconnect();
      if(!["ws://localhost:8765/director","ws://127.0.0.1:8765/director"].includes(url)){
        wsStatus = "rejected";
        return false;
      }
      if (typeof root.WebSocket !== "function") {
        wsStatus = "unavailable";
        return false;
      }
      try {
        ws = transport(url);
        wsStatus = "connecting";
        ws.onopen = () => { wsStatus = "connected"; opts.onPacket?.({type:"connected"}); };
        ws.onclose = () => { wsStatus = "offline"; };
        ws.onerror = () => { wsStatus = "offline"; };
        ws.onmessage = (evt) => {
          try {
            if(!active||typeof evt.data!=="string"||evt.data.length>65536)return;
            const msg = JSON.parse(evt.data);
            opts.onPacket?.(msg);
            if (msg?.type === "director_packet" && Array.isArray(msg.actions)) {
              for (const act of msg.actions.slice(0,16)) {
                if (act.type === "camera_set" && act.preset) cameraDirector?.setPreset(act.preset);
                else if (act.type === "wardrobe_stage" && act.operator && act.stage) setStage(act.operator, act.stage);
                else if (act.type === "wardrobe_strip" && act.operator && act.layer) stripLayer(act.operator, act.layer);
                else if (act.type === "set_countdown") setCountdown(act.seconds, act.caption);
              }
            }
          } catch {
            // Malformed packets never crash the render loop.
          }
        };
        return true;
      } catch {
        wsStatus = "offline";
        return false;
      }
    }

    function step(dt, reduced) {
      if (reduced && active) {
        exit();
        return;
      }
      if (countdown && dt > 0) {
        countdown.remaining = Math.max(0, countdown.remaining - dt);
        onCountdown?.(countdown);
        if (countdown.remaining === 0) {
          const done = countdown;
          countdown = null;
          if (ws && ws.readyState === 1 && ws.bufferedAmount<65536) {
            try { ws.send(JSON.stringify({ type: "timer_event", event: "countdown_complete", caption: done.caption })); } catch {}
          }
        }
      }
    }

    return {
      enter,
      exit,
      stripLayer,
      setStage,
      restoreAgent,
      restoreAll,
      registerVariants,
      registerVoicePack,
      setCountdown,
      sendCommand,
      connect,disconnect,pump:()=>ws?.pump?.(),
      step,
      getStage: (id) => stageByAgent.get(id) || "standard",
      getVoicePack: (heroKey) => voicePacksByHero.get(heroKey) || [],
      get active() { return active; },
      get heat() { return heat; },
      get countdown() { return countdown; },
      get wsStatus() { return wsStatus; }
    };
  }

  const api = { STAGES, LAYER_PATTERNS, discoverClothingLayers, create };
  root.DeskGoonDirector = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(globalThis);
