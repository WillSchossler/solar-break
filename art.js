const palette = {
  C: "#31deff",
  G: "#a7efff",
  M: "#a8bbd2",
  T: "#ff9365",
  B: "#f261b9",
};
const night=document.createElement("canvas");
const sky = document.createElement("canvas");
const stars = Array.from({ length: 380 }, () => [
  Math.random() * W,
  Math.random() * H,
  Math.random() * 1.5,
  Math.random() * 6,
]);
let backgroundKey;
function line(c, x, y, x2, y2, color, width = 1) {
  c.strokeStyle = color;
  c.lineWidth = width;
  c.beginPath();
  c.moveTo(x, y);
  c.lineTo(x2, y2);
  c.stroke();
}
function background(home) {
  const key = canvas.width + "-" + home;
  if (key === backgroundKey) return;
  backgroundKey = key;
  sky.width = canvas.width;
  sky.height = canvas.height;
  night.width=sky.width;night.height=sky.height;
  const c = night.getContext("2d"),
    scale = canvas.width / W;
  c.scale(scale, scale);
  const gradient = c.createRadialGradient(640, 420, 10, 640, 360, 670);
  const shades = home
    ? ["#ff786c", "#962581", "#351456", "#100c31", "#040517"]
    : ["#25154b", "#16102f", "#0b0a26", "#06091f", "#040519"];
  shades.forEach((color, i) => gradient.addColorStop(i / 4, color));
  c.fillStyle = gradient;
  c.fillRect(0, 0, W, H);
  for (const [x, y, r] of stars) {
    c.fillStyle = "#c6daff77";
    c.fillRect(x, y, r, r);
  }
  ridges=buildRidges(home);
  terrain(sky.getContext("2d"),scale,home);
}
function sun(time,home,energy=0){
  const pulse=options.fx?Math.sin(time*.0011):0;
  const y=home?291:470,r=home?228:188;
  ctx.save();ctx.translate(640,y);
  const radius=r*(1.85+energy*(home?.48:.24));
  const halo=ctx.createRadialGradient(0,0,r*.66,0,0,radius);
  halo.addColorStop(0,"#ff783b");halo.addColorStop(.46,"#f824754d");halo.addColorStop(1,"#ef219000");
  ctx.globalAlpha=Math.min(1,(home?.78:.27)+pulse*.04+energy*(home?.28:.1));
  ctx.fillStyle=halo;ctx.fillRect(-radius,-radius,2*radius,2*radius);
  ctx.beginPath();ctx.arc(0,0,r,0,Math.PI*2);ctx.clip();
  const disc=ctx.createLinearGradient(0,-r,0,r);
  disc.addColorStop(0,"#fffdb0");disc.addColorStop(.36,"#ff9455");
  disc.addColorStop(.68,"#ff4367");disc.addColorStop(1,"#eb168d");
  ctx.globalAlpha=(home?.97:.29)+pulse*.025;
  ctx.fillStyle=disc;
  // Paint the cap and first stripe together so translucency never stacks.
  ctx.fillRect(-r,-r,r*2,r*.798+pulse*1.7);
  for(let n=1;n<14;n++){
    const pos=r*(-.30+n*.10)+pulse*1.7;
    ctx.fillRect(-r,pos,r*2,r*(.098-n*.0058));
  }
  ctx.restore();
}
// Build the same seeded silhouette once. Valleys and the mountain bases stay anchored.
function buildRidges(home){
  const horizon=home?493:670,rng=randomFor("ridge");
  return Array.from({length:3},(_,layer)=>{
    const points=[{y:horizon,weight:0}];
    for(let x=0;x<W;x+=32){
      const height=(home?245:112)*Math.abs(x-640)/700*
        (.48+.3*Math.cos(x/64+layer)+rng()*.35);
      points.push({y:horizon-height*(1-layer*.26)-20+layer*9,weight:0});
    }
    for(let i=1;i<points.length-1;i++){
      const p=points[i];
      if(p.y<points[i-1].y&&p.y<points[i+1].y)
        p.weight=Math.min(1,(horizon-p.y)/(home?132:65))*(1-layer*.21);
    }
    return points;
  });
}
let ridges;
function terrain(c,scale,home,signal,time=0){
  c.save();c.scale(scale,scale);
  const horizon=home?493:670,depth=H-horizon;
  const lift=(signal?.peaks||0)*(home?33:11);
  for(let layer=0;layer<3;layer++){
    const points=ridges[layer];
    c.beginPath();c.moveTo(0,horizon);
    for(let i=1;i<points.length;i++){
      const p=points[i];
      c.lineTo(i*32,p.y-lift*p.weight);
    }
    c.strokeStyle=home?"#ea65ed99":"#52498c55";c.lineWidth=1.4;
    c.lineTo(W,horizon);c.closePath();
    c.fillStyle=["#522068","#29114e","#100c2c"][layer];c.fill();
    c.stroke();
    c.beginPath();
    for(let i=0;i<points.length-1;i++){
      const p=points[i],x=i*32;
      c.moveTo(x,p.y-lift*p.weight);
      c.lineTo(x+(x<640?90:-90),horizon);
    }
    c.lineWidth=1;c.strokeStyle="#aa52e836";c.stroke();
    if(lift>0){
      c.beginPath();
      for(let i=1;i<points.length-1;i++){
        const p=points[i];
        if(!p.weight)continue;
        const x=i*32,y=p.y-lift*p.weight;
        c.moveTo(x-18,y+(points[i-1].y-y)*.5625);
        c.lineTo(x,y);c.lineTo(x+18,y+(points[i+1].y-y)*.5625);
      }
      c.globalAlpha=Math.min(home?.92:.5,lift/32);
      c.strokeStyle="#ffbbfa";c.lineWidth=2;c.stroke();c.globalAlpha=1;
    }
  }
  c.fillStyle="#090921";c.fillRect(0,horizon,W,depth);
  const light=Math.max(0,signal?.skyline||0);
  if(light){
    const mist=c.createLinearGradient(0,horizon-depth*.38,0,horizon+depth*.44);
    mist.addColorStop(0,"#ff479400");mist.addColorStop(.46,"#ff549eaa");mist.addColorStop(1,"#9e4dff00");
    c.globalAlpha=Math.min(home?.8:.36,light);c.fillStyle=mist;
    c.fillRect(0,horizon-depth*.38,W,depth*.82);c.globalAlpha=1;
  }
  const waves=signal?musicVisuals.waves:null;
  const gain=options.grid*options.intensity/10000;
  // Both families of lines share the same displacement field. A Gaussian
  // wave packet travels outwards, with a smaller trough behind its crest.
  function surface(x,z){
    if(!waves?.length||z<=0||z>=1)return horizon+depth*z;
    const u=(x-640)/640;
    const distance=z+.17*u*u;
    let sum=0;
    for(let i=0;i<waves.length;i++){
      const wave=waves[i],age=time-wave.start;
      const d=(distance-age*1.3+.06)*9;
      if(Math.abs(d)<3.5)sum+=wave.strength*(1-1.5*d*d)*Math.exp(-d*d-age*.8);
    }
    return horizon+depth*(z-(home?.132:.106)*Math.sin(Math.PI*z)*Math.tanh(sum*gain*1.55));
  }
  const steps=waves?.length?36:1;
  c.beginPath();
  for(let x=-1600;x<3000;x+=112){
    c.moveTo(640+(x-640)*.19,horizon);
    for(let j=1;j<=steps;j++){
      const z=j/steps,px=640+(x-640)*(.19+.81*z);
      c.lineTo(px,surface(px,z));
    }
  }
  c.strokeStyle="#8544ff66";c.lineWidth=1;c.stroke();
  c.beginPath();
  for(let y=0;y<depth;y=y*1.32+6){
    const z=y/depth;
    c.moveTo(0,surface(0,z));
    for(let j=1;j<=steps;j++){
      const x=W*j/steps;c.lineTo(x,surface(x,z));
    }
  }
  c.strokeStyle="#a440f388";c.stroke();
  if(signal?.grid>0){
    c.globalAlpha=Math.min(home?.76:.46,signal.grid*.65);
    c.strokeStyle="#ff89f9";c.lineWidth=1.6;c.stroke();c.globalAlpha=1;
  }
  line(c,0,horizon,W,horizon,"#fb84ee99",2);
  c.restore();
}
function box(x, y, w, h, color, r = 5, stroke) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fillStyle = color;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }
}
function label(text, x, y, size, color = "white", align = "center",maxWidth = W) {
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.font = "bold " + size + "px Segoe UI, sans-serif";
  ctx.fillText(text, x, y, maxWidth);
}
// Reuse the blurred outline across all bricks with the same tint.
const halos = new Map();
function halo(color) {
  if (halos.has(color)) return halos.get(color);
  const sprite = document.createElement("canvas");
  sprite.width = (bw + 24) * 2;
  sprite.height = (bh + 24) * 2;
  const c = sprite.getContext("2d");
  c.scale(2, 2);
  c.shadowBlur = 14;
  c.shadowColor = color;
  c.fillStyle = color;
  c.beginPath();
  c.roundRect(12, 12, bw, bh, 5);
  c.fill();
  c.shadowBlur = 0;
  c.globalCompositeOperation = "destination-out";
  c.fill();
  halos.set(color, sprite);
  return sprite;
}
function drawBrick(b) {
  const { x, y, type } = b;
  const color = b.tint || palette[type];
  const glass = type === "G";
  if (options.fx) {
    ctx.globalAlpha = 0.62;
    ctx.drawImage(halo(color), x - 12, y - 12, bw + 24, bh + 24);
    ctx.globalAlpha = 1;
  }
  box(x, y, bw, bh, glass ? "#55dfff24" : color + "a8", 5, color);
  box(x + 3, y + 3, bw - 6, 4, color + "99", 2);
  box(x + 4, y + bh - 6, bw - 8, 4, "#140a3855", 2);
  if (glass) {
    for (let i = 0; i < 2; i++)
      line(ctx, x + 20 + i * 9, y + 5, x + 9 + i * 9, y + 24, "#dcffffbd", 3);
  } else if (type === "M") {
    for (let j = 0; j < 4; j++)
      line(ctx, x + 22 + j * 9, y + 20, x + 29 + j * 9, y + 9, "#253354", 4);
    for (const i of [8, 70]) box(x + i - 2, y + 12, 5, 5, "#dbeaff", 2);
  } else if (type !== "C") {
    const max = type === "B" ? 2 : 3;
    for (const crack of b.cracks.slice(0, max - b.hp)) {
      for (let i = 0; i < 3; i++)
        line(
          ctx,
          x + crack[i],
          y + i * 9,
          x + crack[i + 1],
          y + (i + 1) * 9,
          "#23082d",
          2.5,
        );
      line(ctx, x + crack[1], y + 9, x + crack[1] + 11, y + 5, "#23082d", 2);
    }
  }
}
function powerIcon(c,i,x,y){
  const color=colors[i];
  c.save();c.translate(x,y);c.lineCap="round";c.fillStyle=color;
  function circle(x,y,r){c.beginPath();c.arc(x,y,r,0,2*Math.PI);c.fill()}
  if(i===2){
    for(const [a,b] of [[0,-5],[-6,5],[6,5]])circle(a,b,4);
  }else if(i===3){
    line(c,-10,6,10,6,color,4);
    c.shadowBlur=7;c.shadowColor=color;
    circle(0,-1,5);c.fillStyle="white";circle(-1,-2,2);
  }else if(i===4){
    c.shadowBlur=5;c.shadowColor=color;
    line(c,-11,7,7,-5,color,3);line(c,-9,6,7,-5,"#fff3ea",1);
    for(let n=0;n<4;n++){
      const a=n*Math.PI/4,dx=Math.cos(a)*5,dy=Math.sin(a)*5;
      line(c,7-dx,-5-dy,7+dx,-5+dy,"#ffccd6",1.3);
    }
  }else if(i===5){
    c.beginPath();c.moveTo(0,-9);
    for(const side of [1,-1]){
      c.lineTo(side*9,-6);c.quadraticCurveTo(side*9,6,0,10);c.lineTo(0,-9);
    }
    c.fill();
  }else{
    c.font="bold 21px Segoe UI";c.textAlign="center";c.fillText(symbols[i],0,7);
  }
  c.restore();
}
function guide(x,y,a,color,width,laser=false){
  let dx=Math.sin(a),dy=-Math.cos(a);
  ctx.save();ctx.beginPath();ctx.moveTo(x,y);
  const r=laser?0:R;
  for(let segment=0;segment<(laser?1:2);segment++){
    const wall=dx>0?(W-r-x)/dx:dx<0?(r-x)/dx:Infinity;
    const {distance}=rayHit(x,y,dx,dy,r,Math.min(wall,(topEdge+r-y)/dy));
    x+=dx*distance;y+=dy*distance;ctx.lineTo(x,y);
    if(distance!==wall)break;
    dx=-dx;
  }
  ctx.setLineDash([8,7]);ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke();ctx.restore();
  if(laser){
    box(x-5,y-5,10,10,"#ff274f",5,"#fff2ec");
  }
}
function draw(time) {
  const home = state === "menu";
  background(home);
  const signal=musicVisuals.update(time,home)?musicVisuals.signals:null;
  const twinkle=Math.max(0,signal?.sparkle||0)*(home?1:.48);
  const scale = canvas.width / W;
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  if (window.horizon) {
    ctx.clearRect(0, 0, W, H);
    box(0, 0, W, H, "rgba(6,5,30," + horizon.opacity + ")", 0);
  } else ctx.drawImage(night,0,0,W,H);
  if ((options.fx||twinkle) && !window.horizon)
    for (const [x, y, r, t] of stars) {
      if (y > (home?490:670) || Math.hypot(x-640,y-(home?291:470)) < (home?229:189)) continue;
      ctx.globalAlpha = Math.min(1,(options.fx?.5+.48*Math.sin(time*.002+t):0)+twinkle*.55);
      ctx.fillStyle = "#ebfbff";
      const size=r*(1.5+twinkle);ctx.fillRect(x,y,size,size);
      if (r > 1.42) {
        const arm=4+twinkle*6;
        ctx.fillRect(x-arm,y,2*arm+2,1);
        ctx.fillRect(x,y-arm,1,2*arm+2);
      }
    }
  ctx.globalAlpha = 1;
  if(!window.horizon){
    sun(time,home,Math.max(0,signal?.glow||0));
    if(signal&&(signal.peaks||signal.grid||signal.skyline||musicVisuals.waves.length))
      terrain(ctx,1,home,signal,time*.001);
    else ctx.drawImage(sky,0,0,W,H);
  }
  if (home) return;
  for (const b of blocks) if (b.hp) drawBrick(b);
  for (const d of drops) {
    box(d.x - 19, d.y - 13, 38, 26, "#101126", 12, colors[d.i]);
    powerIcon(ctx,d.i,d.x,d.y);
  }
  for (const s of shots) line(ctx,s.x,s.y,s.x-22*s.dx,s.y-22*s.dy,"#ff547a",4);
  for (const p of particles) {
    ctx.globalAlpha = Math.min(1, p.t * 3);
    line(ctx, p.x, p.y, p.x + p.dx * 0.045, p.y + p.dy * 0.045, p.color, 3);
  }
  ctx.globalAlpha = 1;
  const left = paddle.x - paddle.w / 2;
  const tint = timers[3] ? colors[3] : "#47e7ff";
  const edge=timers[4]?colors[4]:"#ff69c8";
  const shell=ctx.createLinearGradient(0,base,0,base+18);
  shell.addColorStop(0,"#f1fbff");shell.addColorStop(.19,tint);
  shell.addColorStop(.51,"#274165");shell.addColorStop(1,"#16112e");
  ctx.save();ctx.shadowBlur=options.fx?8*scale:0;ctx.shadowColor=tint;
  box(left,base,paddle.w,18,shell,9,tint);
  ctx.clip();ctx.shadowBlur=0;
  for(const end of [left,left+paddle.w-20]){
    box(end,base,20,18,edge,4);
    box(end+4,base+2,12,3,"#ffffffb0",2);
  }
  ctx.restore();
  if (timers[5]) {
    line(ctx,0,688,W,688,"#729aff44",4+timers[5]*3);
    line(ctx,0,688,W,688,colors[5],timers[5]);
    line(ctx,0,687,W,687,"#defaff");
  }
  for (const n of notices) {
    ctx.globalAlpha = Math.min(1,n.t*4);
    label(n.text,n.x,n.y-45*(0.8-n.t),18,n.color);
  }
  ctx.globalAlpha = 1;
  const next = nextLaunchBall();
  if(laserAim)guide(paddle.x,base,laserAim.angle,"#ff354f",3,true);
  else if (next) {
    // Draw the active guide last so crossings never hide the launch direction.
    for (const b of balls)
      if (b.held && b !== next) guide(b.x, b.y, b.angle, "#bfffff99", 2);
    guide(next.x, next.y, next.angle, colors[3], 3);
  }
  for (const b of balls) {
    const glow = timers[6] ? "#ff641a" : tint;
    if (options.fx) {
      b.trail.forEach(([x, y], i) => {
        ctx.globalAlpha = i / 20;
        box(x - i / 2, y - i / 2, i + 1, i + 1, glow, 9);
      });
      ctx.globalAlpha = 1;
      ctx.shadowBlur = 16 * scale;
      ctx.shadowColor = glow;
      if (timers[6]) {
        box(b.x-12,b.y-12,24,24,glow,12);
        if (active() && !b.held && particles.length < 350 && Math.random() < 0.45)
          particles.push({x:b.x,y:b.y,dx:-b.dx*90+Math.random()*60-30,
            dy:-b.dy*90,color:"#ffad43",t:0.16});
      }
    }
    box(
      b.x - R,
      b.y - R,
      R * 2,
      R * 2,
      timers[6] ? "#ffea79" : b === balls[0] ? "white" : "#74efff",
      R,
    );
    ctx.shadowBlur = 0;
  }
  box(0, 0, W, topEdge, "#08071cf7", 0);
  line(ctx, 0, topEdge, W, topEdge, "#794d96");
  label("SOLAR BREAK", 25, 39, 21, "#ff84cc", "left");
  label(t("score").toUpperCase()+"  "+numberFormat.format(score), 310, 39, 19,"white","center",190);
  label(t("record").toUpperCase()+"  "+numberFormat.format(options[record]), 510, 39, 17, "#a6a4cf","center",184);
  label(infinite ? t("wave").toUpperCase()+"  "+level : t("level").toUpperCase()+"  "+level + "/10", 710, 39, 18);
  label("×" + Math.max(1,...balls.map(b => multiplier(b.chain))), 855, 39, 23, "#ffcb80");
  label("♥ ".repeat(lives), 1020, 40, 25, "#fb6599");
  if (state === "ready")
    label(t(window.horizon?"readyVR":"ready").toUpperCase(), 640, 599, 18, "#deffff");
  let x = 18;
  timers.forEach((v, i) => {
    if (v) {
      const units=v===1?["use","shot","charge"]:["uses","shots","charges"];
      const suffix = i>=3&&i<=5 ? " "+t(units[i-3]) : i===2 ? "" : "s";
      const rank = i === 0 ? " " + ["","I","II","III"][expansionRank] : "";
      const text = names[i] + rank + "  " + Math.ceil(v) + suffix;
      label(text, x, 715, 15, colors[i], "left");
      x += ctx.measureText(text).width + 24;
    }
  });
  if (infinite) {
    ctx.textAlign = "right";
    ctx.fillStyle = "#bab5ed";
    ctx.font = "14px Segoe UI";
    ctx.fillText(t("seed")+" "+seed,1260,715,1260-x);
  }
}
let last = 0,
  accumulator = 0,
  frames = 0,
  stamp = 0;
function tick(now) {
  const elapsed = clamp((now - last) / 1000, 0, 0.05);
  last = now;
  if (active()) {
    accumulator += elapsed;
    while (accumulator >= 1 / 120 && active()) {
      for (let i = 0; i < 4 && active(); i++) step(1 / 480);
      accumulator -= 1 / 120;
      if (options.fx && active()) {
        for (const b of balls) {
            if (b.held) continue;
            b.trail.push([b.x, b.y]);
          if (b.trail.length > 12) b.trail.shift();
        }
        particles = particles.filter((p) => {
          p.x += p.dx / 120;
          p.y += p.dy / 120;
          p.dy += 3;
          p.t -= 1 / 120;
          return p.t > 0;
        });
      }
    }
  } else accumulator = 0;
  draw(now);
  frames++;
  if (now - stamp >= 500) {
    fps = Math.round((frames * 1000) / (now - stamp));
    frames = 0;
    stamp = now;
    if (debug)
      $("stats").textContent =
        " " +
        fps +
        " FPS · " +
        (balls?.length || 0) +
        " "+t("balls")+" · " +
        (balls?.[0] && !balls[0].held ? Math.round(speed()) : 0) +
        " px/s · " +
        (remaining || 0) +
        " ◇";
  }
}
function frame(now) {
  if (!window.horizon) {classicPads(now);tick(now);paintToast(now);}
  requestAnimationFrame(frame);
}
translate();sync();menu();
requestAnimationFrame(frame);
