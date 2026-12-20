// Two physical keys, one mouse button and two standard gamepad buttons per action.
const defaultMap={
  moveL:["KeyA"], moveR:["KeyD"], aimL:["KeyQ"], aimR:["KeyE"],
  launch:["Space","","Mouse0","Pad0","Pad7"],
  p4:["KeyF","","Mouse2","Pad2","Pad6"],
  pause:["KeyP","ScrollLock","Mouse1","Pad1","Pad9"],
  prev:["ArrowLeft","","","Pad14"], nextTrack:["ArrowRight","","","Pad15"],
  louder:["ArrowUp","","","Pad12"], quieter:["ArrowDown","","","Pad13"],
  muted:["KeyM"]
};
const actions=Object.keys(defaultMap), mapStore="solar-controls-1";
const mediaActions={prev:"left",nextTrack:"right",louder:"up",quieter:"down"};
let bindingsMap=structuredClone(defaultMap), captureSlot=null;
try{
  const saved=JSON.parse(localStorage.getItem(mapStore));
  if(saved&&actions.every(a=>Array.isArray(saved[a])&&saved[a].length<=5&&
    saved[a].every(v=>v===null||typeof v==="string")))bindingsMap=saved;
}catch{}
// Discard obsolete button bindings while keeping both keyboard slots.
const fixedAxes = {moveL:"leftStick",moveR:"leftStick",aimL:"rightStick",aimR:"rightStick"};
for(const action of Object.keys(fixedAxes))bindingsMap[action].splice(2);
function bindingFor(code){
  return code&&actions.find(a=>bindingsMap[a].includes(code));
}
function heldAction(action){
  return bindingsMap[action].some(code=>code&&keys.has(code));
}
function keyName(code){
  if(!code)return "+";
  if(code.startsWith("Pad"))return ["A","B","X","Y","LB","RB","LT","RT","View","Start","L3","R3","↑","↓","←","→"][+code.slice(3)]||code;
  if(code.startsWith("Mouse"))return [t("left"),t("middle"),t("right"),"M4","M5"][+code.slice(5)];
  return ({Space:t("space"),ArrowLeft:"←",ArrowRight:"→",ArrowUp:"↑",ArrowDown:"↓"})[code]||
    code.replace(/^(Key|Digit)/,"");
}
function saveBindings(){
  try{localStorage.setItem(mapStore,JSON.stringify(bindingsMap))}catch{alert(t("mapError"))}
  renderBindings();
}
function resetBindings(){
  bindingsMap=structuredClone(defaultMap);
  saveBindings();
}
function captureEnd(){
  if(!captureSlot)return;
  const {button,action,i}=captureSlot;
  button.textContent=keyName(bindingsMap[action][i]);
  button.classList.remove("listening");
  captureSlot=null;
  $("mapHint").textContent=t("mapHint");
}
function captureInput(code){
  const {action,i,button}=captureSlot;
  if(code==="Escape"){captureEnd();return}
  const clear=code==="Delete"||code==="Backspace";
  const device=code.startsWith("Pad")?3:code.startsWith("Mouse")?2:0;
  if(!clear&&(!code||code==="Tab"||device!==(i<2?0:i===2?2:3)))return;
  const old=bindingsMap[action][i]||"",other=bindingFor(code);
  captureEnd();
  if(!clear&&other&&other!==action){
    if(!confirm(t("swap",{key:keyName(code),action:t(other)})))return;
    bindingsMap[other][bindingsMap[other].indexOf(code)]=old;
  }else if(other===action)return;
  bindingsMap[action][i]=clear?"":code;
  saveBindings();
  $(button.id).focus({preventScroll:true});
}
function renderBindings(){
  captureEnd();
  const box=$("bindings"),help=document.querySelector("#help .keys");
  box.replaceChildren(); help.replaceChildren();
  const hint=document.createElement("p");
  hint.id="mapHint";hint.setAttribute("role","status");hint.textContent=t("mapHint");
  const header=document.createElement("div");
  for(const name of ["",t("keyboard"),t("mouse"),t("gamepad")]){
    const span=document.createElement("span");span.textContent=name;header.append(span);
  }
  box.append(hint,header);
  for(const action of actions){
    const row=document.createElement("div"),label=document.createElement("span");
    label.textContent=t(action);row.append(label);
    const axis=fixedAxes[action];
    for(let i=0;i<(axis?2:5);i++){
      const button=document.createElement("button"),code=bindingsMap[action][i];
      const device=t(i<2?"keyboard":i===2?"mouse":"gamepad");
      button.id="bind-"+action+i;
      button.textContent=keyName(code);
      button.title=t(action)+" · "+device+" · "+button.textContent;
      button.setAttribute("aria-label",button.title);
      button.onclick=()=>{
        captureEnd();keys.clear();
        captureSlot={action,i,button};
        button.classList.add("listening");button.textContent="…";
        hint.textContent=device+" · "+t("listen");
      };
      row.append(button);
    }
    if(axis){
      const mouse=document.createElement("span"),stick=document.createElement("span");
      mouse.textContent=t(axis==="leftStick"?"mouse":"wheel");
      stick.textContent=t(axis);
      stick.className="fixedStick";
      row.append(mouse,stick);
    }
    box.append(row);
    const line=document.createElement("div"),caps=document.createElement("b");
    caps.textContent=bindingsMap[action].filter(Boolean).map(c=>(c.startsWith("Pad")?"🎮 ":"")+keyName(c)).join(" / ")||"—";
    line.append(t(action),caps);help.append(line);
  }
  const reset=document.createElement("button");
  reset.textContent=t("resetMap");reset.onclick=resetBindings;
  box.append(reset);
  for(const el of [box,help])el.append(document.createElement("br"),t("fixedInputs")+" "+t("sticks"));
}
window.addEventListener("blur",captureEnd);
window.addEventListener("keydown",e=>{
  if(!captureSlot)return;
  e.preventDefault();e.stopImmediatePropagation();
  if(!e.repeat&&!e.altKey&&!e.ctrlKey&&!e.metaKey)captureInput(e.code);
},true);
window.addEventListener("pointerdown",e=>{
  blockCaptureClick=false;
  if(!captureSlot)return;
  if(captureSlot.i===2){
    // Consume the assignment click even when it lands on another UI button.
    if(e.button===0)blockCaptureClick=true;
    e.preventDefault();e.stopImmediatePropagation();
    captureInput("Mouse"+e.button);
  }else captureEnd();
},true);
function pressAction(code,repeat=false){
  const action=bindingFor(code);
  if(!action)return;
  if(mediaActions[action]){
    if(!repeat||["louder","quieter"].includes(action))mediaCommand(mediaActions[action]);
  }else if(!repeat){
    if(action==="pause")goBack();
    else if(action==="muted")mute();
    else if(active()){
      keys.add(code);
      if(action==="launch")launch();
      if(action==="p4")holdLaser(code);
      if(action==="aimL"||action==="aimR")aimBy(action==="aimR"?.018:-.018);
    }
  }
}
function releaseAction(code){
  keys.delete(code);
  if(bindingFor(code)==="p4")releaseLaser(code);
}
let suppressMenu=false,blockCaptureClick=false;
window.addEventListener("click",e=>{
  if(blockCaptureClick&&e.detail){
    blockCaptureClick=false;
    e.preventDefault();e.stopImmediatePropagation();
  }
},true);
window.addEventListener("pointerdown",e=>{
  if(e.button===2)suppressMenu=!$("settings").hidden||active();
},true);
