"use strict";
window.DeskCollection={
  attach(panel,catalog){
    const ids=new Set(window.deskVerifiedArchives);
    const files=window.deskCollectionManifest?.matched||[];
    if(!window.deskVerifiedArchives && !files.length)return;
    const states=new Map();
    for(const f of files){
      const id=Number(f.id);
      if(f.kind==="character" && catalog.some(row=>row[0]===String(f.key||f.id)))
        states.set(id,"Wardrobe");
      else if(f.kind==="audio" && DeskGoonDirector.playable(f.url||f.file) &&
              Object.values(DeskVariantCatalog.DEFAULT_OPERATOR_HEROES).includes(f.hero))
        states.set(id,"Voice");
      else if(!states.has(id))states.set(id,"Needs conversion");
    }
    const rows=DeskVariantCatalog.ENTRIES.map(e=>({
      label:e.hero.replaceAll("_"," ")+" / "+e.title,
      state:states.get(e.id)||(ids.has(e.id)?"Archived":"Unverified")
    }));
    const search=panel.querySelector("input"),filter=panel.querySelector("select");
    const list=panel.querySelector("ul");
    panel.querySelector("summary").textContent="Local collection · "+ids.size+" verified / "+rows.length;
    panel.querySelector("p").textContent="Archives need prepared models or audio. In Director, type voice to cycle clips for the followed operator or stop voice to pause.";
    for(const state of new Set(rows.map(r=>r.state))){
      filter.add(new Option(state+" ("+rows.filter(r=>r.state===state).length+")",state));
    }
    function render(){
      const term=search.value.trim().toLowerCase();
      list.replaceChildren();
      for(const {label,state} of rows){
        if(filter.value && filter.value!==state || !label.toLowerCase().includes(term))continue;
        const li=document.createElement("li"),tag=document.createElement("strong");
        tag.textContent=state;
        li.append(tag," ",label);
        list.append(li);
      }
      if(!list.childElementCount)list.textContent="No matches";
    }
    search.oninput=filter.onchange=render;
    render();
    panel.hidden=false;
  }
};
