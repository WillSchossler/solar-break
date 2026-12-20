const music = new Audio();
let tracks=[],index=0,url=null,resumePlaylist=false,historyTracks=[];
let trackUntil=0,trackSince=0,volumeUntil=0,storageFailed=false;
const toast=$("toast"),pen=toast.getContext("2d");
const dbReady=new Promise((resolve,reject)=>{
  const req=indexedDB.open("solar-break-music",1);
  req.onupgradeneeded=()=>req.result.createObjectStore("playlist");
  req.onsuccess=()=>resolve(req.result);
  req.onerror=()=>reject(req.error);
});
function storageError(){
  storageFailed=true;
  $("storage").textContent=t("storageError");
}
async function persist(added=[],removed=[]){
  try{
    const db=await dbReady;
    const tx=db.transaction("playlist","readwrite");
    tx.onabort=storageError;
    const store=tx.objectStore("playlist");
    for(const entry of added)store.put(entry.file,entry.key);
    for(const entry of removed)store.delete(entry.key);
  }catch{storageError()}
}
function remember(){
  try{
    localStorage.setItem("solar-index",String(index));
  }catch{}
}
window.addEventListener("pagehide",remember);
function renderTracks(){
  $("storage").textContent=storageFailed?t("storageError"):t("saved",{n:tracks.length});
  $("track").textContent=tracks[index]?.file.name||t("empty");
  $("playlist").replaceChildren();
  for(const entry of tracks){
    const row=document.createElement("div"),select=document.createElement("button"),remove=document.createElement("button");
    select.textContent=entry.file.name;select.title=entry.file.name;
    if(entry===tracks[index])select.className="current";
    select.onclick=()=>{historyTracks=[];selectTrack(tracks.indexOf(entry))};
    remove.textContent="×";remove.title=t("remove");
    remove.setAttribute("aria-label",remove.title+" "+entry.file.name);
    remove.onclick=()=>removeTrack(entry);
    row.append(select,remove);$("playlist").append(row);
  }
}
// Read the common ID3v2 title/artist frames without decoding the entire file.
async function metadata(file){
  const bytes=new Uint8Array(await file.slice(0,262144).arrayBuffer());
  const decode=(a,b,encoding="latin1")=>new TextDecoder(encoding).decode(bytes.subarray(a,b)).replace(/\0/g,"").trim();
  const version=bytes[3];
  if(decode(0,3)!=="ID3"||![3,4].includes(version))return {};
  const data={};
  for(let pos=10;pos+10<=bytes.length;){
    const id=decode(pos,pos+4);
    if(!/^[A-Z0-9]{4}$/.test(id))break;
    const size=bytes.slice(pos+4,pos+8).reduce((v,b)=>v*(version===4?128:256)+b,0);
    pos+=10;
    if(!size||pos+size>bytes.length)break;
    const encoding=["latin1","utf-16le","utf-16be","utf-8"][bytes[pos]];
    if(encoding&&["TIT2","TPE1"].includes(id))
      data[id]=decode(pos+1,pos+size,encoding==="utf-16le"&&bytes[pos+1]===254?"utf-16be":encoding);
    pos+=size;
  }
  return data;
}
function selectTrack(i,autoplay=true){
  const entry=tracks[i];
  if(!entry)return;
  index=i;
  if(url)URL.revokeObjectURL(url);
  const parts=entry.file.name.replace(/\.[^.]+$/,"").split(" - ");
  entry.artist=parts.length>1?parts.shift():"";
  entry.title=parts.join(" - ");
  metadata(entry.file).then(tags=>{
    entry.artist=tags.TPE1||entry.artist;
    entry.title=tags.TIT2||entry.title;
  }).catch(()=>{});
  url=URL.createObjectURL(entry.file);
  music.src=url;
  remember();renderTracks();
  if(autoplay)playMusic();
}
function changeTrack(step){
  if(!tracks.length)return;
  let next=(index+step+tracks.length)%tracks.length;
  if(options.shuffle&&tracks.length>1){
    if(step<0&&historyTracks.length)next=tracks.indexOf(historyTracks.pop());
    else{
      if(step>0){
        historyTracks.push(tracks[index]);
        if(historyTracks.length>200)historyTracks.shift();
      }
      next=(index+1+Math.floor(Math.random()*(tracks.length-1)))%tracks.length;
    }
  }
  selectTrack(next);
}
function playMusic(){
  if(!url)return;
  resumePlaylist=false;
  const current=url;
  music.play().catch(error=>{
    if(url===current&&error.name==="NotAllowedError")resumePlaylist=true;
  });
}
function toggleMusic(){
  if(url)music.paused?playMusic():music.pause();
}
music.addEventListener("seeking",musicVisuals.reset);
music.onplaying=()=>{
  if(!audio)unlock();
  $("toggle").textContent="Ⅱ";
  const now=performance.now();
  if(now>=trackUntil)trackSince=now;
  trackUntil=now+4400;
};
music.onpause=()=>{$("toggle").textContent="▶";remember()};
music.onended=()=>changeTrack(1);
music.onerror=()=>{
  if(url&&music.currentSrc===url&&music.error&&music.error.code!==1)
    removeTrack(tracks[index],true);
};
function removeTrack(entry,failed=false){
  const i=tracks.indexOf(entry);
  if(i<0)return;
  const playing=failed||!music.paused||resumePlaylist;
  tracks.splice(i,1);persist([], [entry]);
  historyTracks=historyTracks.filter(e=>e!==entry);
  if(!tracks.length){emptyPlaylist();return}
  if(i===index)selectTrack(i%tracks.length,playing);
  else{if(i<index)index--;remember();renderTracks()}
}
function emptyPlaylist(){
  music.pause();music.removeAttribute("src");music.load();
  if(url)URL.revokeObjectURL(url);
  url=null;index=0;trackUntil=0;resumePlaylist=false;historyTracks=[];
  tracks=[];remember();renderTracks();
}
$("clearTracks").onclick=()=>{
  if(tracks.length&&confirm(t("clearAsk"))){persist([],tracks);emptyPlaylist()}
};
let nextKey=0;
const restored=dbReady.then(db=>new Promise((resolve,reject)=>{
  const req=db.transaction("playlist").objectStore("playlist").openCursor();
  req.onerror=()=>reject(req.error);
  req.onsuccess=()=>{
    const c=req.result;
    if(!c){resolve();return}
    nextKey=Math.max(nextKey,c.key+1);
    if(c.value instanceof Blob&&c.value.name)tracks.push({file:c.value,key:c.key});
    c.continue();
  };
})).then(()=>{
  if(!tracks.length)return;
  try{
    index=(Number(localStorage.getItem("solar-index"))>>>0)%tracks.length;
  }catch{}
  selectTrack(index);
}).catch(storageError);
// Wait for both the initial menu and IndexedDB before inviting the player.
document.addEventListener("DOMContentLoaded",async()=>{
  await restored;
  if(tracks.length||storageFailed||$("home").hidden||$("vr").disabled||
     window.horizon||debug||location.hash==="#preview")return;
  view("musicInvite");
  $("chooseMusic").focus({preventScroll:true});
},{once:true});
$("chooseMusic").onclick=()=>{
  menu();
  $("files").click();
};
$("files").onchange=async e=>{
  const files=Array.from(e.target.files);
  e.target.value="";
  await restored;
  const signature=f=>JSON.stringify([f.name,f.size,f.lastModified]);
  const known=new Set(tracks.map(e=>signature(e.file))),added=[];
  for(const file of files){
    if(known.has(signature(file)))continue;
    known.add(signature(file));added.push({file,key:nextKey++});
  }
  tracks.push(...added);
  persist(added);
  if(!url)selectTrack(0);
  else renderTracks();
};
function mediaCommand(command){
  if(command==="left"||command==="right")changeTrack(command==="left"?-1:1);
  if(command==="up"||command==="down"){
    options.music=clamp(options.music+(command==="up"?5:-5),0,100);
    volumeUntil=performance.now()+1800;
    sync();save();
    if($("music")){
      $("music").value=options.music;
      $("music").previousElementSibling.textContent=options.music+"%";
    }
  }
}
function paintToast(now){
  const entry=tracks[index],showTrack=entry&&now<trackUntil,showVolume=now<volumeUntil;
  toast.hidden=!!window.horizon||!(showTrack||showVolume);
  if(!showTrack&&!showVolume)return false;
  // Match the game's backing resolution while keeping the original layout units.
  const scale=options.resolution/720;
  if(toast.width!==420*scale){
    toast.width=420*scale;
    toast.height=150*scale;
  }
  pen.setTransform(scale,0,0,scale,0,0);
  pen.clearRect(0,0,420,150);
  function pill(x,y,w,h,r,color){
    pen.fillStyle=color;pen.beginPath();pen.roundRect(x,y,w,h,r);pen.fill();
  }
  if(showTrack){
    const fade=clamp(Math.min((now-trackSince)/200,(trackUntil-now)/350),0,1);
    const overlaps=active()&&balls.some(b=>b.x>840&&b.y>490&&b.y<650);
    pen.save();pen.globalAlpha=overlaps?fade*.27:fade;pen.translate(0,10*(1-fade));
    pill(16,58,340,82,14,active()?"#0b082899":"#0b0828ec");pill(17,72,4,54,2,"#ff6dbb");
    pen.font="bold 21px Segoe UI";pen.fillStyle="#f5faff";
    pen.fillText("♫  "+entry.title,35,entry.artist?92:106,300);
    pen.font="17px Segoe UI";pen.fillStyle="#82eeee";pen.fillText(entry.artist,36,119,300);
    pen.restore();
  }
  if(showVolume){
    pill(365,7,54,133,14,"#100c30ee");pill(388,18,8,87,4,"#35295c");
    const h=options.muted?0:87*options.music/100;
    pill(388,105-h,8,h,4,"#ff73ca");
    pen.fillStyle="#aff";pen.font="bold 15px monospace";pen.fillText(options.muted?"×":options.music+"%",374,128);
  }
  return true;
}
