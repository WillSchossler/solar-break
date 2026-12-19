const palette = {
  C: "#31deff",
  G: "#a7efff",
  M: "#a8bbd2",
  T: "#ff9365",
  B: "#f261b9",
};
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
  const c = sky.getContext("2d"),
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
  if (home) {
    const sun = c.createLinearGradient(0, 60, 0, 480);
    sun.addColorStop(0, "#fffbb0");
    sun.addColorStop(0.33, "#ffad55");
    sun.addColorStop(1, "#ff207d");
    c.fillStyle = sun;
    c.save();
    c.beginPath();
    c.arc(640, 291, 228, 0, Math.PI * 2);
    c.clip();
    for (let y = 63; y < 510; y += 21)
      c.fillRect(0, y, W, Math.min(22, 25 - y * 0.038));
    c.restore();
  }
  const horizon = home ? 493 : 670;
  const rng = randomFor("ridge");
  for (let layer = 0; layer < 3; layer++) {
    let previous = horizon;
    for (let x = 0; x < W; x += 32) {
      const height =
        (home ? 245 : 112) *
        (Math.abs(x - 640) / 700) *
        (0.48 + 0.3 * Math.cos(x / 64 + layer) + rng() * 0.35);
      const y = horizon - height * (1 - layer * 0.26) - 20 + layer * 9;
      c.fillStyle = ["#522068", "#29114e", "#100c2c"][layer];
      c.beginPath();
      c.moveTo(x, previous);
      c.lineTo(x + 32, y);
      c.lineTo(x + 32, horizon);
      c.lineTo(x, horizon);
      c.fill();
      line(c, x, previous, x + 32, y, home ? "#ea65ed99" : "#52498c55", 1.4);
      line(c, x, previous, x + (x < 640 ? 90 : -90), horizon, "#aa52e836");
      previous = y;
    }
  }
  c.fillStyle = "#090921";
  c.fillRect(0, horizon, W, H - horizon);
  for (let x = -1600; x < 3000; x += 112)
    line(c, 640 + (x - 640) * 0.19, horizon, x, H, "#8544ff66");
  for (let y = 0; y < H - horizon; y = y * 1.32 + 6)
    line(c, 0, horizon + y, W, horizon + y, "#a440f388");
  line(c, 0, horizon, W, horizon, "#fb84ee99", 2);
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
function label(text, x, y, size, color = "white", align = "center") {
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.font = "bold " + size + "px Segoe UI, sans-serif";
  ctx.fillText(text, x, y);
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
function guide(x, y, a, color, width) {
  const dx = Math.sin(a),
    dy = -Math.cos(a);
  let length = 0;
  for (; length < 235; length += 3) {
    const px = x + dx * length,
      py = y + dy * length;
    if (
      px < R ||
      px > W - R ||
      py < topEdge + R ||
      blocks.some(
        (b) =>
          b.hp &&
          b.type !== "G" && (!timers[6] || b.type === "M") &&
          px > b.x - R &&
          px < b.x + bw + R &&
          py > b.y - R &&
          py < b.y + bh + R,
      )
    )
      break;
  }
  ctx.setLineDash([7, 7]);
  line(ctx, x, y, x + dx * length, y + dy * length, color, width);
  ctx.setLineDash([]);
}
function draw(time) {
  const home = state === "menu";
  background(home);
  const scale = canvas.width / W;
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  if (window.horizon) {
    ctx.clearRect(0, 0, W, H);
    box(0, 0, W, H, "rgba(6,5,30," + horizon.opacity + ")", 0);
  } else ctx.drawImage(sky, 0, 0, W, H);
  if (options.fx && !window.horizon)
    for (const [x, y, r, t] of stars) {
      if (home && (y > 490 || Math.hypot(x - 640, y - 291) < 229)) continue;
      ctx.globalAlpha = 0.5 + 0.48 * Math.sin(time * 0.002 + t);
      ctx.fillStyle = "#ebfbff";
      ctx.fillRect(x, y, r * 1.5, r * 1.5);
      if (r > 1.42) {
        ctx.fillRect(x - 4, y, 10, 1);
        ctx.fillRect(x, y - 4, 1, 10);
      }
    }
  ctx.globalAlpha = 1;
  if (home) return;
  for (const b of blocks) if (b.hp) drawBrick(b);
  for (const d of drops) {
    box(d.x - 19, d.y - 13, 38, 26, "#101126", 12, colors[d.i]);
    if (d.i === 2) {
      for (const [x,y] of [[0,-5],[-6,5],[6,5]])
        box(d.x+x-4,d.y+y-4,8,8,colors[2],4);
    } else if (d.i === 5) {
      ctx.fillStyle = colors[5];
      ctx.beginPath();
      ctx.moveTo(d.x,d.y-9);
      for (const side of [1,-1]) {
        ctx.lineTo(d.x+side*9,d.y-6);
        ctx.quadraticCurveTo(d.x+side*9,d.y+6,d.x,d.y+10);
        ctx.lineTo(d.x,d.y-9);
      }
      ctx.fill();
    } else if (d.i === 7) label("♥",d.x,d.y+7,22+2*Math.sin(time/130),colors[7]);
    else label(symbols[d.i], d.x, d.y + 7, 21, colors[d.i]);
  }
  for (const s of shots) box(s.x - 2, s.y, 4, 22, "#ff547a", 2);
  for (const p of particles) {
    ctx.globalAlpha = Math.min(1, p.t * 3);
    line(ctx, p.x, p.y, p.x + p.dx * 0.045, p.y + p.dy * 0.045, p.color, 3);
  }
  ctx.globalAlpha = 1;
  const left = paddle.x - paddle.w / 2;
  const tint = timers[3] ? colors[3] : "#47e7ff";
  box(left, base, paddle.w, 18, "#173057", 9, tint);
  box(left + 14, base + 2, paddle.w - 28, 6, tint, 3);
  for (const x of [left, left + paddle.w - 19])
    box(x, base - 2, 19, 22, timers[4] ? colors[4] : "#ff69c8", 6);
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
  if (next) {
    // Draw the active guide last so crossings never hide the launch direction.
    for (const b of balls)
      if (b.held && b !== next) guide(b.x, b.y, b.angle, "#bfffff99", 2);
    if (next.serve) guide(next.x, next.y, next.angle, "#bfffff", 2);
    else guide(next.x, next.y, next.angle, colors[3], 3);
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
  label("PONTOS  " + score, 310, 39, 19);
  label("RECORDE  " + options[record], 510, 39, 17, "#a6a4cf");
  label(infinite ? "ONDA  " + level : "FASE  " + level + "/10", 710, 39, 18);
  label("×" + Math.max(1,...balls.map(b => multiplier(b.chain))), 855, 39, 23, "#ffcb80");
  label("♥ ".repeat(lives), 1020, 40, 25, "#fb6599");
  if (state === "ready")
    label("CLIQUE OU ESPAÇO PARA LANÇAR", 640, 548, 19, "#b2ffff");
  let x = 18;
  timers.forEach((v, i) => {
    if (v) {
      const suffix = ["s", "s", "", " usos", " tiros", " cargas", "s"][i];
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
    ctx.fillText("Seed " + seed,1260,715,1260-x);
  }
}
let last = 0,
  accumulator = 0,
  frames = 0,
  stamp = 0;
function tick(now, render = true) {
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
  if (!render) return;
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
        " bolas · " +
        (balls?.[0] && !balls[0].held ? Math.round(speed()) : 0) +
        " px/s · " +
        (remaining || 0) +
        " blocos";
  }
}
function frame(now) {
  if (!window.horizon) tick(now);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
