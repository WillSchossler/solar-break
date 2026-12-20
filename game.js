const W = 1280,
  H = 720,
  topEdge = 65,
  base = 651, paddleHeight = 18,
  R = 9,
  bw = 78,
  bh = 29;
const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
const keys = new Set();
const laserIntervalMs = 100;
let nextLaserAt = 0;
let laserAim = null;
let state = "menu",
  infinite,
  seed,
  level,
  score,
  lives,
  expansionRank, idle, notices,
  record,
  blocks,
  balls,
  drops,
  shots,
  timers,
  particles,
  paddle,
  phase,
  assistRandom,
  move,
  remaining,
  fps = 0;
function randomFor(text) {
  let value = 2166136261;
  for (const char of text)
    value = Math.imul(value ^ char.charCodeAt(0), 16777619);
  return () => {
    value = (Math.imul(value, 1664525) + 1013904223) >>> 0;
    return value / 4294967296;
  };
}
function brick(x, y, type, motion = 0, drop = -1) {
  const rng = randomFor([seed, level, x, y].join(":"));
  const cracks = Array.from({ length: 2 }, (_, i) => {
    const px = 10 + i * 36 + rng() * 19;
    return [px, px + rng() * 14 - 7, px + rng() * 20 - 10, px + rng() * 15 - 7];
  });
  return {
    x,
    y,
    origin: x,
    type,
    motion,
    drop,
    cracks,
    hp: type === "M" ? Infinity : type === "T" ? 3 : type === "B" ? 2 : 1,
  };
}
function dropType(value) {
  // Split the retired bonus between multiball, laser and piercing.
  return [20, 20, 41, 57, 76, 85, 97, 100].findIndex(limit => value * 100 < limit);
}
function layout() {
  const rng = randomFor(seed + "|" + level);
  const rows = infinite ? 4 + Math.floor(phase / 4) : 5 + Math.floor(level / 3);
  const pattern = infinite ? Math.floor(rng() * 10) : level - 1;
  for (let j = 0; j < rows; j++) {
    const moving = level >= 6 && (j === 1 || j === 4 || j === 6);
    const offset = moving ? (j % 2 ? 1 : -1) : 0;
    for (let i = 0; i < 13; i++) {
      const x = Math.abs(i - 6),
        y = Math.abs(j - (rows - 1) / 2);
      if (moving && x === 6) continue;
      const shape = [
        j !== 0 || x < 4,
        x + j < 8,
        x >= y || j === 0,
        (x + j) % 3 !== 1,
        x + y <= 5,
        x !== 3 || j % 2,
        x % 2 === 0 || y < 2,
        x + y > 2,
        x === 0 || x + y < 6,
        (x + j) % 4 !== 0,
      ];
      if (!shape[pattern] || (infinite && rng() < 0.09)) continue;
      const roll = rng();
      let type = "C";
      if (level >= 2 && roll < 0.2) type = "G";
      else if (level >= 3 && roll > 0.85 - phase * 0.012)
        type = level >= 5 && rng() < 0.38 ? "T" : "B";
      // Sparse metal on the top row leaves an open approach from below.
      if (level >= 4 && j === 0 && i % 4 === 2) type = "M";
      const block = brick(
        85 + i * 86,
        107 + j * 39,
        type,
        offset,
        rng() < 0.22 ? dropType(rng()) : -1,
      );
      if (block.hp > 1 && block.hp < Infinity) {
        // Keep the layout RNG unchanged so existing seeds still give the same waves.
        const reward = randomFor(`${seed}|${level}|${i}|${j}|resistant-drop`)();
        if (reward < 0.25) block.drop = 4;
        else if (reward < 0.70) block.drop = 6;
        else if (block.drop === 4 || block.drop === 6) block.drop = -1;
      }
      // Thin the original rolls independently so seeds keep their layouts.
      // Ordinary: 22% → 18%. Reinforced: piercing 45% → 25%, laser stays 25%.
      if (block.drop >= 0) {
        const reinforced = block.hp > 1 && block.hp < Infinity;
        const keep = reinforced ? (block.drop === 6 ? 25/45 : 1) : 18/22;
        if (randomFor([seed,level,block.x,block.y,"keep"].join("|"))() >= keep) block.drop = -1;
      }
      if (["C","B","T"].includes(type))
        block.tint = ["#9673ff", "#648aff", "#31deff", "#43f5cf", "#72ee98"][
          j % 5
        ];
      blocks.push(block);
    }
  }
  if (!blocks.some((b) => b.type !== "M")) blocks.push(brick(600, 460, "C"));
}
function start(mode, n = 1, test = false) {
  if (resumePlaylist && url) playMusic();
  infinite = mode;
  level = n;
  score = 0;
  lives = 3;
  seed = mode
    ? $("code").value.trim() ||
      String(crypto.getRandomValues(new Uint32Array(1))[0])
    : "solar";
  if (mode) $("code").value = seed;
  record = mode ? "endless" : "classic";
  prepare(test);
}
function ball(x, y, angle) {
  return { x, y, dx: Math.sin(angle), dy: -Math.cos(angle), trail: [], chain: 0, angle };
}
function resetLife() {
  timers = Array(8).fill(0);
  drops = [];
  shots = [];
  laserAim = null;
  nextLaserAt = 0;
  particles = [];
  expansionRank = 0;
  idle = 0;
  notices = [];
  paddle = { x: 640, target: 640, w: 174 };
  assistRandom = randomFor(seed + "|" + level + "|" + lives);
  balls = [{ ...ball(640, base - R, 0.28), serve: true, held: true, offset: 0 }];
  keys.clear();
  state = "ready";
  view("");
}
function prepare(test = false) {
  phase = infinite ? Math.min(20, level) : level * 1.6;
  move = 0;
  blocks = [];
  resetLife();
  if (test) {
    phase = 20;
    blocks = [brick(601, 320, "G"), brick(601, 291, "T")];
    balls = [ball(640, 410, 0)];
    state = "play";
  } else layout();
  remaining = blocks.filter((b) => b.type !== "M").length;
}
let advanceAfter=0;
function dialog(kind) {
  laserAim = null;
  state = kind;
  keys.clear();
  view("overlay");
  const title={pause:"pause",next:infinite?"waveDone":"complete",win:"win",lost:"lost"};
  $("title").textContent=t(title[kind]);
  $("result").textContent=t("score")+" "+numberFormat.format(score)+" · "+
    (infinite?t("wave")+" "+level+" · "+t("seed")+" "+seed:t("level")+" "+level+"/10");
  $("resume").textContent=t(kind==="next"?(infinite?"nextWave":"next"):"resume");
  $("restart").hidden=$("homeButton").hidden=kind==="next";
  $("configure").hidden=kind!=="pause";
  advanceAfter=performance.now()+350;
  $("resume").hidden = !["pause", "next"].includes(kind);
  $("resume").onclick = () => {
    if (kind === "next") {
      if(performance.now()<advanceAfter)return;
      const laserAmmo = timers[4];
      const shield = timers[5];
      level++;
      prepare();
      timers[4] = laserAmmo;
      timers[5] = shield;
    } else resume();
  };
}
function resume() {
  last = performance.now();
  accumulator = 0;
  state = balls.every((b) => b.held) && balls[0].serve ? "ready" : "play";
  view("");
}
function active() {
  return state === "play" || state === "ready";
}
function speed() {
  // Keep the opening speed and the endless/debug curves intact.
  if (infinite || phase === 20) return 420 + phase * 19;
  return 450.4 + (level - 1) * 24;
}
function angleAt(x,center=paddle.x) {
  const a = clamp((x - center) / (paddle.w / 2), -1, 1) * 1.14;
  return Math.abs(a) < 0.08 ? (a < 0 ? -0.08 : 0.08) : a;
}
function nextLaunchBall() {
  return balls.find((b) => b.held);
}
function launch() {
  if (!active()) return;
  const b = nextLaunchBall();
  if (b) {
    b.serve = b.held = false;
    b.dx = Math.sin(b.angle);
    b.dy = -Math.cos(b.angle);
    state = "play";
    beep(320);
  }
}
function holdLaser(source) {
  if (!laserAim && state === "play" && timers[4])
    laserAim = { source, angle: 0 };
}
function releaseLaser(source) {
  if (!laserAim || laserAim.source !== source) return;
  const angle = laserAim.angle;
  laserAim = null;
  fire(angle);
}
function laserPad(id, buttons, old, xr=false) {
  const held = list => xr ? list[0] || list[4] : list[2] || list[6];
  if (held(buttons) && !held(old)) holdLaser(id);
  if (!held(buttons) && held(old)) releaseLaser(id);
}
function fire(angle=0) {
  const now = performance.now();
  if (state === "play" && timers[4] && now >= nextLaserAt) {
    nextLaserAt = now + laserIntervalMs;
    shots.push({ x: paddle.x, y: base, dx: Math.sin(angle), dy: -Math.cos(angle) });
    timers[4]--;
    window.horizon?.pulse(.6);
    beep(1100, 90, 0.18, "sawtooth");
  }
}
function points(value, x, y, color) {
  score += value;
  if (color) notices.push({text: "+" + value, x: clamp(x, 45, W-45), y, color, t: 0.8});
  if (!debug && score > options[record]) {
    options[record] = score;
    save();
  }
}
function multiplier(n) {
  return n >= 25 ? 5 : n >= 16 ? 4 : n >= 11 ? 3 : n >= 7 ? 2 : n >= 4 ? 1.5 : 1;
}
function grant(i) {
  if (!names[i]) return;
  // Timed bonuses count as full while the HUD shows the maximum.
  const full = [
    expansionRank === 3 && timers[0] > 44,
    false,
    balls.length >= options[2],
    timers[3] === 9, timers[4] === 9, timers[5] === 3,
    timers[6] > 15, lives === 3,
  ][i];
  if (i === 0) {
    expansionRank = Math.min(3, expansionRank + 1);
    timers[i] = Math.min(45, timers[i] + (timers[i] ? 10 : options[i]));
  } else if (i === 2) {
    const source = balls[0];
    while (balls.length < options[2]) {
      const angle = (balls.length % 2 ? 1 : -1) * (0.35 + 0.15 * balls.length);
      balls.push(ball(source.x, source.y, angle));
    }
    state = "play";
  } else if (i === 7) lives = Math.min(3, lives + 1);
  else if (i === 6) timers[i] = Math.min(16, timers[i] + 10);
  else if (i === 5) timers[i] = Math.min(3, timers[i] + 1);
  else timers[i] = Math.min(9, timers[i] + 3);
  if (full)
    points(i === 7 ? 1000 : 250, paddle.x, base-35, colors[i]);
  window.horizon?.pulse(.6);
  beep(530, 1600, 0.3, "triangle");
}
function burst(x, y, color, count = 10) {
  window.horizon?.burst(x, y, color, count);
  if (!options.fx) return;
  for (let i = 0; i < count && particles.length < 350; i++) {
    particles.push({
      x,
      y,
      color,
      dx: Math.random() * 340 - 170,
      dy: Math.random() * 320 - 200,
      t: 0.2 + Math.random() * 0.4,
    });
  }
}
function hit(b, source, laser = false) {
  if (source) window.horizon?.pulse(.45);
  const metal = b.type === "M";
  const piercing = source && timers[6];
  if (metal && !piercing && !laser) {
    beep(180, 70, 0.12, "square");
    return;
  }
  b.hp = piercing || metal ? 0 : b.hp - 1;
  const x = b.x + bw/2, y = b.y + 14;
  burst(x, y, b.tint || palette[b.type], metal ? 36 : b.type === "G" ? 23 : 9);
  if (b.hp) {
    beep(200, 90, 0.14, "triangle");
    return;
  }
  if (!metal) remaining--;
  idle = 0;
  const factor = source ? multiplier(++source.chain) : 1;
  if (metal) beep(145, 35, 0.32, "triangle");
  else {
    const tone = (b.type === "G" ? 1600 : 460) * (1 + (factor-1)*0.12);
    beep(tone, tone*1.7, 0.14);
  }
  points(Math.round({ C:100, G:75, B:200, T:300, M:400 }[b.type] * factor),
    x, y, options.fx && factor > 1 ? "#ffdf93" : null);
  if (b.drop >= 0) drops.push({ x, y, i: b.drop });
}
// Resolve circle contacts in small relative-motion steps. At maximum speed
// a ball advances less than 2 pixels per step, well below its radius.
function advance(b, dt) {
  if (b.held) return;
  const velocity = speed();
  b.x += b.dx * velocity * dt;
  b.y += b.dy * velocity * dt;
  if (b.x < R || b.x > W - R) {
    b.x = clamp(b.x, R, W - R);
    b.dx *= -1;
    window.horizon?.pulse(.3);
    beep(270, 210, 0.05);
  }
  if (b.y < topEdge + R) {
    b.y = topEdge + R;
    b.dy = Math.abs(b.dy);
    window.horizon?.pulse(.3);
    beep(270, 210, 0.05);
  }
  catchPaddle(b);
  if (timers[5] && b.dy > 0 && b.y >= 679) {
    timers[5]--;
    window.horizon?.pulse(1);
    b.y = 679;
    b.dy *= -1;
    burst(b.x, 688, colors[5], 32);
    beep(880, 140, 0.28, "triangle");
  }
  for (const block of blocks) {
    if (
      !block.hp ||
      Math.abs(b.x - block.x - 39) > 48 ||
      Math.abs(b.y - block.y - 14.5) > 23.5
    )
      continue;
    const nx = b.x - clamp(b.x, block.x, block.x + bw);
    const ny = b.y - clamp(b.y, block.y, block.y + bh);
    const distance = Math.hypot(nx, ny);
    if (distance >= R) continue;
    if (block.type === "G" || (timers[6] && block.type !== "M")) {
      hit(block, b);
      continue;
    }
    const ux = distance ? nx / distance : 0,
      uy = distance ? ny / distance : 1;
    b.x += ux * (R - distance + 0.001);
    b.y += uy * (R - distance + 0.001);
    const relativeX = b.dx - (block.vx || 0) / velocity;
    const dot = relativeX * ux + b.dy * uy;
    if (dot >= 0) continue;
    hit(block, b);
    const dx = b.dx - 2 * dot * ux,
      dy = b.dy - 2 * dot * uy;
    const angle = clamp(Math.atan2(Math.abs(dx), Math.abs(dy)), 0.055, 1.24);
    b.dx = Math.sign(dx || 1) * Math.sin(angle);
    b.dy = Math.sign(dy || -1) * Math.cos(angle);
  }
}
// Sweep the whole paddle between pointer samples. Only descending balls
// can be rescued, and only until the ball clears the underside.
function catchPaddle(b,old=paddle.x){
  if(b.held||b.dy<=0||b.y<base-R||b.y>=base+paddleHeight+R)return;
  const reach=paddle.w/2+R;
  if(b.x<Math.min(old,paddle.x)-reach||b.x>Math.max(old,paddle.x)+reach)return;
  // A complete pass uses the leading edge at contact, not the far edge at rest.
  const center=Math.abs(b.x-paddle.x)<=reach?paddle.x:clamp(old,b.x-reach,b.x+reach);
  b.y = base - R;
  const angle = angleAt(b.x,center);
  b.dx = Math.sin(angle);
  b.dy = -Math.cos(angle);
  b.chain = 0;
  window.horizon?.pulse(.8);
  beep(310, 590, 0.12);
  if (timers[3]) {
    timers[3]--;
    b.held = true;
    b.aimed = false;
    b.offset = clamp(b.x-center,R-paddle.w/2,paddle.w/2-R);
    b.x = paddle.x + b.offset;
    b.angle = angle;
  }
}
function positionPaddle(x) {
  const old = paddle.x;
  paddle.x = clamp(x, paddle.w / 2, W - paddle.w / 2);
  for (const b of balls)
    if (!b.held) {
      if(state==="play")catchPaddle(b,old);
    } else {
      b.offset = clamp(b.offset, R - paddle.w / 2, paddle.w / 2 - R);
      b.x = paddle.x + b.offset;
      b.trail.length = 0;
      if(!b.aimed)b.angle = clamp(b.angle + (paddle.x - old) * 0.004, -1.15, 1.15);
    }
}
const maxAim=70*Math.PI/180;
let padAxis=0,aimAxis=0;
function aimBy(delta){
  if(!active()||!delta)return;
  if(laserAim){
    laserAim.angle=clamp(laserAim.angle+delta,-maxAim,maxAim);
    return;
  }
  const b=nextLaunchBall();
  if(!b)return;
  b.aimed=true;
  b.angle=clamp(b.angle+delta,-maxAim,maxAim);
}
function keyboardDirection(){
  if(!window.horizon)return Number(heldAction("moveR"))-Number(heldAction("moveL"));
  return Number(keys.has("KeyD"))-Number(keys.has("KeyA"));
}
// Shared by the guides and the laser's swept collision test.
function rayHit(x,y,dx,dy,radius,limit){
  let distance=limit, target=null;
  for(const b of blocks){
    if(!b.hp)continue;
    const x1=b.x-radius-x,x2=b.x+bw+radius-x;
    if(!dx&&(x1>0||x2<0))continue;
    const near=Math.max(0,(b.y+bh+radius-y)/dy,dx?Math.min(x1/dx,x2/dx):0);
    const far=Math.min((b.y-radius-y)/dy,dx?Math.max(x1/dx,x2/dx):Infinity);
    if(near<=far&&near<=distance){distance=near;target=b}
  }
  return {distance,target};
}
function step(dt) {
  const direction=keyboardDirection() || (window.horizon ? horizon.axis : padAxis * options.stickSpeed / 100);
  const aim=(window.horizon ? Number(keys.has("KeyE"))-Number(keys.has("KeyQ"))
    : Number(heldAction("aimR"))-Number(heldAction("aimL")))||aimAxis;
  if(aim)aimBy(aim*dt*1.45);
  paddle.w = 174 * (1 + 0.2 * expansionRank);
  if (direction) paddle.target = paddle.x + direction * 850 * dt;
  paddle.target = clamp(paddle.target, paddle.w / 2, W - paddle.w / 2);
  // Each slider unit adds one millisecond to the filter time constant.
  const follow = direction || !options.smoothing
    ? 1 : -Math.expm1(-1000 * dt / options.smoothing);
  positionPaddle(paddle.x + (paddle.target - paddle.x) * follow);
  if (state === "ready") return;
  for (const i of [0, 6]) {
    timers[i] = Math.max(0, timers[i] - dt);
    if (i === 0 && !timers[i]) expansionRank = 0;
  }
  for (const n of notices) n.t -= dt;
  if (notices.length) notices = notices.filter(n => n.t > 0);
  if (remaining <= 3 && balls.some(b => !b.held) && (idle += dt) >= 10 + remaining * 5) {
    drops.push({ x: 90 + assistRandom() * (W-180), y: topEdge+14, i: 4 });
    idle = 0;
  }
  move += dt * (0.9 + phase * 0.06);
  for (const block of blocks)
    if (block.motion) {
      const next = block.origin + block.motion * 80 * Math.sin(move);
      block.vx = (next - block.x) / dt;
      block.x = next;
    }
  for (const b of balls) advance(b, dt);
  for (const shot of shots) {
    const {distance,target}=rayHit(shot.x,shot.y,shot.dx,shot.dy,0,1100*dt);
    shot.x+=shot.dx*distance;
    shot.y+=shot.dy*distance;
    if (target) {
      hit(target, null, true);
      shot.y = -1;
    }
  }
  shots = shots.filter((s) => s.y > topEdge && s.x>=0 && s.x<=W);
  balls = balls.filter((b) => b.y < H + R);
  if (!remaining) {
    beep(350, level === 10 ? 2200 : 1200, 0.8);
    dialog(!infinite && level === 10 ? "win" : "next");
    return;
  }
  if (!balls.length) {
    beep(420, 45, 0.6, "triangle");
    if (--lives) resetLife();
    else dialog("lost");
    return;
  }
  drops = drops.filter((d) => {
    d.y += 175 * dt;
    if (
      d.y >= base - 12 &&
      d.y < base + 15 &&
      Math.abs(d.x - paddle.x) < paddle.w / 2 + 12
    ) {
      grant(d.i);
      return false;
    }
    return d.y < H + 16;
  });
}
canvas.onpointermove = (e) => {
  if (window.horizon) return;
  if (!active() || keyboardDirection()) return;
  const rect = canvas.getBoundingClientRect();
  paddle.target = ((e.clientX - rect.left) * W) / rect.width;
  if (!options.smoothing) positionPaddle(paddle.target);
};
window.addEventListener("contextmenu",e=>{
  e.preventDefault();
  if(!window.horizon&&!active()&&e.target!==canvas&&$("settings").hidden&&!suppressMenu)goBack();
});
canvas.onwheel=e=>{
  e.preventDefault();
  if(!window.horizon)aimBy(-Math.sign(e.deltaY)*Math.PI/90);
};
window.addEventListener("pointerdown",e=>{
  if(window.horizon)return;
  if(e.target===canvas&&active()){
    e.preventDefault();
    pressAction("Mouse"+e.button);
  }else if(state==="pause"&&!$("overlay").hidden&&bindingFor("Mouse"+e.button)==="pause"&&!e.target.closest("button")){
    e.preventDefault();goBack();
  }
});
window.addEventListener("pointerup",e=>releaseAction("Mouse"+e.button));
window.addEventListener("mousedown",e=>{if(window.horizon&&e.button===2)holdLaser("mouse")});
window.addEventListener("mouseup",e=>{if(window.horizon&&e.button===2)releaseLaser("mouse")});
const menuKeys={KeyW:"up",KeyS:"down",KeyA:"left",KeyD:"right"};
window.onkeydown=e=>{
  if(e.defaultPrevented||e.altKey||e.ctrlKey||e.metaKey)return;
  if(window.horizon){
    if(e.code.startsWith("Arrow"))mediaCommand(e.code.slice(5).toLowerCase());
    if(e.code==="KeyM"&&!e.repeat)mute();
    if(active()){
      keys.add(e.code);
      if(e.code==="KeyF"&&!e.repeat)holdLaser("keyboard");
      if(["KeyQ","KeyE"].includes(e.code)&&!e.repeat)aimBy(e.code==="KeyE"?.018:-.018);
    }
    return;
  }
  if(e.code==="Escape"){e.preventDefault();if(!e.repeat)goBack();return}
  if(e.target.matches("input,select")&&!active())return;
  if(!active()&&bindingFor(e.code)==="pause"&&e.code!=="Space"&&e.code!=="Enter"){
    e.preventDefault();if(!e.repeat)goBack();return;
  }
  if(!active()&&menuKeys[e.code]){
    e.preventDefault();navigate(menuKeys[e.code]);return;
  }
  const action=bindingFor(e.code);
  if(!active()&&(!["pause","muted"].includes(action)&&!mediaActions[action]||
      e.target.matches("button")&&["Space","Enter"].includes(e.code)))return;
  if(action){e.preventDefault();pressAction(e.code,e.repeat)}
};
const padStates=new Map();
function navigate(direction){
  const list=[...document.querySelectorAll("section:not([hidden]) :is(button,input,select)")]
    .filter(el=>el.getClientRects().length&&!el.disabled);
  if(!list.length)return;
  const i=list.indexOf(document.activeElement);
  const item=list[i];
  if(direction==="ok"){
    if(item?.tagName==="SELECT")navigate("right");
    else (item||list[0]).click();
    return;
  }
  const step=["down","right"].includes(direction)?1:-1;
  if(["left","right"].includes(direction)&&item?.matches("select,[type=range]")){
    if(item.tagName==="SELECT")item.selectedIndex=(item.selectedIndex+step+item.length)%item.length;
    else item.stepUp(step);
    item.dispatchEvent(new Event("input"));return;
  }
  list[i<0?0:(i+step+list.length)%list.length].focus();
}
function classicPads(now){
  padAxis=aimAxis=0;
  const pads=navigator.getGamepads?.()||[];
  for(const id of padStates.keys())if(!pads[id]){
    padStates.delete(id);
    for(const code of keys)if(code.startsWith("Pad"))keys.delete(code);
    if(String(laserAim?.source).startsWith("Pad"))laserAim=null;
    if(laserAim?.source===id)laserAim=null;
  }
  for(const pad of pads){
    if(pad?.mapping!=="standard")continue;
    const old=padStates.get(pad.index)||[];
    const down=pad.buttons.map(b=>b.pressed);
    padStates.set(pad.index,down);
    if(captureSlot){
      const pressed=down.findIndex((v,i)=>v&&!old[i]);
      if(pressed>=0)captureInput("Pad"+pressed);
      continue;
    }
    for(let i=0;i<down.length;i++){
      const code="Pad"+i;
      if(old[i]&&!down[i])releaseAction(code);
      if(!down[i])continue;
      if(!active()&&[0,1,7,9].includes(i)&&bindingFor(code)!=="pause"){
        if(!old[i]){
          if(i===1||i===9)goBack();else navigate("ok");
        }
        continue;
      }
      if(old[i]){
        if(!["louder","quieter"].includes(bindingFor(code)))continue;
        if(now<old.repeatAt){down.repeatAt=old.repeatAt;continue}
      }
      pressAction(code,old[i]);
      down.repeatAt=now+(old[i]?140:400);
    }
    if(active()){
      if(Math.abs(pad.axes[0])>.16)padAxis=pad.axes[0];
      if(Math.abs(pad.axes[2])>.16)aimAxis=pad.axes[2];
    }else{
      const [x,y]=pad.axes;
      const dir=Math.abs(y)>.6?(y<0?"up":"down"):Math.abs(x)>.6?(x<0?"left":"right"):null;
      if(dir){
        down.navAt=old.navAt;
        if(!old.navAt||now>=old.navAt){navigate(dir);down.navAt=now+240}
      }
    }
  }
}
window.onkeyup=e=>{
  if(window.horizon){
    keys.delete(e.code);
    if(e.code==="KeyF")releaseLaser("keyboard");
  }else releaseAction(e.code);
};
window.onblur = () => {keys.clear();laserAim=null};
document.onvisibilitychange = () => {
  if (document.hidden && active()) dialog("pause");
};
