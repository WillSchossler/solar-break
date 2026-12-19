const $ = (id) => document.getElementById(id);
const canvas = document.querySelector("canvas"),
  ctx = canvas.getContext("2d");
const debug = location.hash === "#debug";
const names = ["Expansão", "Lenta", "Multibola", "Cola", "Laser", "Escudo", "Perfurante", "Vida"];
const symbols = ["↔", "◷", "∴", "∪", "ϟ", "⬡", "✦", "♥"];
const colors = [
  "#56ffd0",
  "#75dcff",
  "#ff82e7",
  "#ffca61",
  "#ff596f",
  "#91aaff", "#ff9438", "#ff436d",
];
const defaults = {
  resolution: 1080,
  fx: true,
  smoothing: 0,
  muted: false,
  sfx: 40,
  music: 35,
  classic: 0,
  endless: 0,
};
const ranges = [
  [8, 20, 15],
  [5, 15, 15],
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
function view(id) {
  document.body.classList.toggle("playing", !id);
  document.querySelectorAll("section").forEach((s) => (s.hidden = s.id !== id));
  document.activeElement.blur();
}
function menu() {
  state = "menu";
  keys.clear();
  $("classic").textContent = "RECORDE  " + options.classic;
  $("endless").textContent = "RECORDE  " + options.endless;
  view("home");
}
const music = new Audio();
let resumePlaylist = false,
  tracks = [],
  index = 0,
  url;
function changeTrack(step, autoplay = true) {
  if (!tracks.length) return;
  index = (index + step + tracks.length) % tracks.length;
  if (url) URL.revokeObjectURL(url);
  url = URL.createObjectURL(tracks[index]);
  music.src = url;
  $("track").textContent = tracks[index].name;
  try { localStorage.setItem("solar-index", String(index)); } catch {}
  if (autoplay) playMusic();
}
function playMusic() {
  resumePlaylist = false;
  const current = url;
  music.play().catch(() => {
    if (current === url)
      $("track").textContent = "Não foi possível tocar esta faixa.";
  });
}
music.onended = () => changeTrack(1);
$("files").onchange = (e) => {
  if (e.target.files.length) {
    tracks = [...e.target.files];
    index = 0;
    changeTrack(0);
    e.target.value = "";
    persistPlaylist();
  }
};
function toggleMusic() {
  if (url) music.paused ? playMusic() : music.pause();
}
let audio, master;
function unlock() {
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
  if (window.horizon && (freq === 310 || freq === 1100 || freq === 530 || freq === 880))
    horizon.pulse(freq === 880 ? 0.65 : 0.2);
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
  $("sound").textContent = options.muted ? "× SOM OFF" : "♫ SOM ON";
  if (canvas.height !== options.resolution) {
    canvas.width = (options.resolution * 16) / 9;
    canvas.height = options.resolution;
  }
}
function mute() {
  options.muted = !options.muted;
  sync();
  save();
  $("muted").checked = options.muted;
  $("sound").blur();
}
function resetOptions() {
  options = { ...defaults, classic: options.classic, endless: options.endless };
  fields();
  sync();
  save();
}
function fields() {
  $("fields").replaceChildren();
  for (const [key, label] of [
    ["resolution", "Vídeo"],
    ["fx", "Efeitos visuais (FX)"],
    ["smoothing", "Suavização do mouse"],
    ["muted", "Silenciar tudo"],
    ["sfx", "Efeitos sonoros"],
    ["music", "Música"],
    ...names.slice(0,3).map((n, i) => [i, n]),
  ]) {
    const row = document.createElement("label");
    row.textContent = label;
    const control = document.createElement(
      key === "resolution" ? "select" : "input",
    );
    const group = document.createElement("span"),
      output = document.createElement("span");
    if (key === "resolution") {
      for (const [v, n] of [
        [720, "HD · 1280×720"],
        [1080, "Full HD · 1920×1080"],
        [1440, "QHD · 2560×1440"],
      ])
        control.add(new Option(n, v));
    } else if (typeof options[key] === "boolean") {
      control.type = "checkbox";
      control.checked = options[key];
    } else {
      control.type = "range";
      const [min, max] = ranges[key] || [0, 100];
      control.min = min;
      control.max = max;
    }
    control.id = String(key);
    control.value = options[key];
    function update() {
      if (key === "smoothing") {
        output.textContent = options.smoothing ? options.smoothing + "%" : "Direto";
        return;
      }
      if (control.type === "range")
        output.textContent =
          options[key] +
          (key === 2
            ? " bolas"
            : key === 4
              ? " tiros"
              : ranges[key]
                ? " s"
                : "%");
    }
    control.oninput = () => {
      options[key] =
        control.type === "checkbox" ? control.checked : Number(control.value);
      update();
      sync();
      save();
    };
    update();
    group.append(output, control);
    row.append(group);
    $("fields").append(row);
  }
}
$("legend").innerHTML = names
  .map(
    (n, i) =>
      '<span style="color:' +
      colors[i] +
      '">' +
      symbols[i] +
      " " +
      n +
      "</span>",
  )
  .join(" · ");
fields();
sync();

// Store the audio bytes, since object URLs expire when this page closes.
const playlistDB = new Promise((resolve, reject) => {
  const req = indexedDB.open("solar-break-music", 1);
  req.onupgradeneeded = () => req.result.createObjectStore("playlist");
  req.onsuccess = () => resolve(req.result);
  req.onerror = () => reject(req.error);
});
let revision = 0;
async function persistPlaylist() {
  const version = ++revision;
  const files = tracks;
  $("storage").textContent = "Salvando…";
  try {
    const db = await playlistDB;
    const tx = db.transaction("playlist", "readwrite");
    const store = tx.objectStore("playlist");
    store.clear();
    files.forEach((file, i) => store.put(file, i));
    tx.oncomplete = () => {
      if (revision === version) $("storage").textContent = files.length
        ? files.length + " faixa(s) salvas neste navegador." : "Lista apagada.";
    };
    tx.onabort = storageError;
  } catch { storageError(); }
}
function storageError() {
  $("storage").textContent = "Falha no armazenamento local. Confira o espaço livre e as permissões.";
}
playlistDB.then(db => {
  const req = db.transaction("playlist").objectStore("playlist").getAll();
  req.onerror = storageError;
  req.onsuccess = () => {
    if (revision || !req.result.length) return;
    tracks = req.result;
    try { index = Number(localStorage.getItem("solar-index")) >>> 0; } catch {}
    resumePlaylist = true;
    changeTrack(0, false);
    $("storage").textContent = tracks.length + " faixa(s) salvas neste navegador.";
    if (typeof state !== "undefined" && active()) playMusic();
  };
}).catch(storageError);
$("clearTracks").onclick = () => {
  music.pause();
  music.removeAttribute("src");
  music.load();
  if (url) URL.revokeObjectURL(url);
  url = null;
  tracks = [];
  $("track").textContent = "Selecione uma ou mais faixas";
  persistPlaylist();
};
