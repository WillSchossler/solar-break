const $ = (id) => document.getElementById(id);
const canvas = document.querySelector("canvas"),
  ctx = canvas.getContext("2d");
const debug = location.hash === "#debug";
// Keep index 1 vacant so existing settings retain their power-up IDs.
const names = [];
const symbols = ["↔", , "∴", null, null, "⬡", "✦", "♥"];
const colors = [
  "#56ffd0",
  null,
  "#ff82e7",
  "#ffca61",
  "#ff596f",
  "#91aaff", "#ff9438", "#ff436d",
];
const defaults = {
  resolution: 1080,
  shuffle: false, fx: true,
  smoothing: 0,
  muted: false,
  sfx: 40,
  music: 35,
  classic: 0,
  endless: 0,
};
const ranges = [
  [8, 20, 15],
  ,
  [2, 5, 3],
];
ranges.forEach((r, i) => (defaults[i] = r[2]));
let options = { ...defaults };
try {
  const data = JSON.parse(localStorage.getItem("solar-break-v2") || "{}");
  for (const k in defaults) {
    const v = data?.[k];
    if (typeof defaults[k] === "boolean") {
      if (typeof v === "boolean") options[k] = v;
      continue;
    }
    const [min, max] = ranges[k] || [
      0,
      k === "classic" || k === "endless" ? Number.MAX_SAFE_INTEGER : 100,
    ];
    if (
      k === "resolution"
        ? [720, 1080, 1440].includes(v)
        : Number.isSafeInteger(v) && v >= min && v <= max
    )
      options[k] = v;
  }
} catch {}
function save() {
  try {
    localStorage.setItem("solar-break-v2", JSON.stringify(options));
  } catch {}
}
let audio, master;
function unlock() {
  if (resumePlaylist && url) playMusic();
  if (!window.AudioContext) return;
  if (!audio) {
    audio = new AudioContext();
    master = audio.createGain();
    master.connect(audio.destination);
    sync();
  }
  if (audio.state === "suspended") audio.resume().catch(() => {});
}
for (const type of ["keydown", "pointerdown"])
  window.addEventListener(type, unlock, { capture: true });
function beep(freq, end = 2 * freq, duration = 0.09, type = "sine") {
  if (!audio || options.muted) return;
  const o = audio.createOscillator(),
    gain = audio.createGain(),
    t = audio.currentTime;
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  o.frequency.exponentialRampToValueAtTime(end, t + duration);
  gain.gain.setValueAtTime(0.19, t);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);
  o.connect(gain).connect(master);
  o.start();
  o.stop(t + duration);
}
function sync() {
  music.volume = options.music / 100;
  music.muted = options.muted;
  if (master) master.gain.value = options.muted ? 0 : options.sfx / 100;
  if (canvas.height !== options.resolution) {
    canvas.width = (options.resolution * 16) / 9;
    canvas.height = options.resolution;
  }
}
function mute() {
  options.muted = !options.muted;
  sync();
  save();
  if ($("muted")) $("muted").checked = options.muted;
  volumeUntil=performance.now()+1800;
}
function resetOptions() {
  options = { ...defaults, classic: options.classic, endless: options.endless };
  fields();
  sync();
  save();
}

let preference = "auto", language, numberFormat, category = "general";
try { preference = localStorage.getItem("solar-language") || preference } catch {}
const languages=Object.fromEntries(Object.entries(catalogs).map(([id,dict])=>[id,dict.nativeName]));
function t(key, args={}) {
  return (catalogs[language]?.[key] ?? catalogs.en[key] ?? key)
    .replace(/{(\w+)}/g, (_,name)=>args[name] ?? "");
}
function records(){
  for(const id of ["classic","endless"])
    $(id).textContent=t("record").toUpperCase()+"  "+numberFormat.format(options[id]);
}
function setLanguage(id){
  preference=id;
  try{localStorage.setItem("solar-language",preference)}catch{}
  translate();
}
function translate(){
  const preferred=(navigator.languages||[navigator.language])
    .map(code=>languages[code]?code:Object.keys(languages).find(id=>id.split("-")[0]===code.split("-")[0]))
    .find(Boolean);
  language=languages[preference]?preference:preferred||"en";
  document.documentElement.lang=language;
  numberFormat=new Intl.NumberFormat(language);
  names.length=0;
  for(const i of [0,2,3,4,5,6,7]) names[i]=t("p"+i);
  document.querySelectorAll("[data-t]").forEach(el=>el.textContent=t(el.dataset.t));
  document.querySelectorAll("[data-tip]").forEach(el=>el.title=t(el.dataset.tip));
  $("code").placeholder=t("random");
  records();
  document.querySelectorAll(".keys").forEach(el=>{
    el.replaceChildren();
    const bindings=[
      ["move",t("mouse")+" / A D"],["aim",t("wheel")+" / Q E"],
      ["launch",t("left")+" / "+t("space")+" / A"],["p4",t("right")+" / F / X"],
      ["pause",t("middle")+" / Esc / P / B"],["music","← →   ·   ↑ ↓   ·   M"]
    ];
    for(const [key,value] of bindings){
      const row=document.createElement("div"),keycap=document.createElement("b");
      keycap.textContent=value;
      row.append(t(key),keycap);el.append(row);
    }
    el.append(t("sticks"));
  });
  document.querySelectorAll(".legend").forEach(el=>{
    el.replaceChildren();
    names.forEach((name,i)=>{
      const row=document.createElement("div"),title=document.createElement("b");
      const icon=document.createElement("canvas");
      icon.width=72;icon.height=48;
      const pen=icon.getContext("2d");
      pen.scale(2,2);powerIcon(pen,i,18,12);
      title.style.color=colors[i];title.textContent=name;
      row.append(icon,title,t("d"+i));el.append(row);
    });
  });
  $("tabs").replaceChildren();
  for(const [id,glyph] of [["general","◎"],["video","▣"],["controls","✥"],["audio","♫"],["powers","✦"]]){
    const tab=document.createElement("button");
    tab.dataset.tab=id;
    tab.textContent=glyph+"   "+t(id);
    tab.onclick=()=>{category=id;fields()};
    $("tabs").append(tab);
  }
  fields();renderTracks();
  if(debug)debugPanel();
}
function view(id) {
  document.body.classList.toggle("playing", !id);
  document.querySelectorAll("section").forEach(s=>s.hidden=s.id!==id);
  document.activeElement.blur();
  if(id==="settings")fields();
}
function menu() {
  state="menu"; keys.clear();records(); view("home");
}
function goBack(){
  if(window.horizon||state==="next")return;
  if(!$("settings").hidden && state==="pause")dialog("pause");
  else if(active())dialog("pause");
  else if(state==="pause")resume();
  else menu();
}
function leave(restart){
  if(state==="pause"&&!confirm(t("discard")))return;
  restart?start(infinite):menu();
}
function fields(){
  $("category").textContent=t(category);
  $("page").scrollTop=0;
  for(const tab of $("tabs").children)tab.setAttribute("aria-pressed",tab.dataset.tab===category);
  $("library").hidden=category!=="audio";
  $("powers").hidden=category!=="powers";
  $("bindings").hidden=category!=="controls";
  $("fields").replaceChildren();
  const groups={general:["language"],video:["resolution","fx","fullscreen"],controls:["smoothing"],
    audio:["muted","sfx","music","shuffle"],powers:[0,2]};
  for(const key of groups[category]){
    const row=document.createElement("label"),group=document.createElement("span"),out=document.createElement("span");
    row.textContent=names[key]||t(key);
    const choices=key==="language"?{auto:t("auto"),...languages}:
      key==="resolution"?{720:"HD · 1280×720",1080:"Full HD · 1920×1080",1440:"QHD · 2560×1440"}:null;
    const el=document.createElement(choices?"select":"input");
    el.id=String(key);
    if(choices){
      for(const [id,n] of Object.entries(choices))el.add(new Option(n,id));
      el.value=key==="language"?preference:options[key];
    }else if(typeof options[key]==="boolean"||key==="fullscreen"){
      el.type="checkbox";el.checked=key==="fullscreen"?!!document.fullscreenElement:options[key];
    }else{
      el.type="range";[el.min,el.max]=ranges[key]||[0,100];el.value=options[key];
    }
    function update(){
      if(el.type==="range")out.textContent=key==="smoothing"&&!options[key]?t("direct"):
        options[key]+(key===2?" "+t("balls"):key===0?" s":"%");
    }
    el.oninput=()=>{
      if(key==="language"){
        setLanguage(el.value);$("language").focus();return;
      }
      if(key==="fullscreen"){
        (document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen())
          .catch(()=>el.checked=!!document.fullscreenElement);
        return;
      }
      options[key]=el.type==="checkbox"?el.checked:Number(el.value);
      if(key==="music")volumeUntil=performance.now()+1800;
      if(key==="shuffle")historyTracks=[];
      update();sync();save();
    };
    update();group.append(out,el);row.append(group);$("fields").append(row);
  }
}
document.onfullscreenchange=()=>{if($("fullscreen"))$("fullscreen").checked=!!document.fullscreenElement};


function debugPanel(){
  const panel=$("debug"),stage=document.createElement("select");
  stage.id="stage";panel.hidden=false;panel.replaceChildren(stage);
  for(let i=1;i<=10;i++)stage.add(new Option(t("level")+" "+i,i));
  function add(title,fn){
    const button=document.createElement("button");
    button.textContent=title;button.onclick=fn;panel.append(button);
  }
  add(t("play"),()=>start(false,Number(stage.value)));
  add(t("restart"),()=>active()&&prepare());
  add("G",()=>start(false,1,true));
  names.forEach((name,i)=>add(name,()=>active()&&grant(i)));
  const stats=document.createElement("span");
  stats.id="stats";panel.append(stats);
}
