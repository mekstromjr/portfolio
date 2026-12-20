// Mission Control for / and /projects/: a blocky 3D model of Apollo's Mission Operations Control Room 2, drawn with Three.js.
// The room fills the window, phones included. It stays hidden without JavaScript or WebGL, and the project list is
// then the page, with a note saying why; with the room running, that list becomes the "All projects" drawer.
// A phone held upright gets the room too, with a notice (dismissible) that it reads best turned sideways.
// Rendering happens on demand (camera moves, drags, hover, resize, the one-second wall clock), never in an idle loop.
// Four views share the room: "title" (the home page: the name on the big front screen), "about" (pushed in to
// that screen, with About laid over it), "homelab" (the right wing's two screens) and "projects" (the consoles).
// Masthead links fly between them in place. The DSKY lies on the GUIDO desk and opens in a panel. An open project
// is shown on its own console: the description and screenshot on its two CRTs, the links on its button strip.
// Wall screens carry one of two sets, switched by a toggle: "mine" (HTML laid over them) or "apollo" (drawn).

const section = document.querySelector(".mocr");
// Narrow and upright, as a phone held upright: the room still runs, with a notice suggesting landscape.
const UPRIGHT_PHONE = "(max-width: 46rem) and (orientation: portrait)";

function webglAvailable() {
  try {
    const probe = document.createElement("canvas");
    return Boolean(probe.getContext("webgl2") || probe.getContext("webgl"));
  } catch {
    return false;
  }
}

const note = document.querySelector(".mocr-note");
const NOTES = {
  unavailable: "This page is also a 3D model of Apollo's Mission Control, with each project at its own console. Your "
    + "browser couldn't start the 3D view this time, so here's the list. A recent Chrome, Safari or Firefox should show the room.",
};
function showNote(kind) {
  if (!note) return;
  note.textContent = kind ? NOTES[kind] : "";
  note.hidden = !kind;
}

let room = null;   // a promise for the running room's controls, once it has been started
// While Three.js downloads, the stage is already up and dark (html.mocr-booting). When the room is ready it appears
// with only its screens lit, the name already on the big one, and the ceiling lights come on row by row.
function launch() {
  if (!room) {
    section.hidden = false;
    document.documentElement.classList.add("mocr-ready", "mocr-booting");
  }
  room ||= start().catch((error) => {
    console.warn("Mission Control could not start; showing the list only.", error);
    section.hidden = true;
    document.documentElement.classList.remove("mocr-ready", "mocr-booting");
    showNote("unavailable");
    return null;
  });
}

if (section) {
  if (!webglAvailable()) {
    showNote("unavailable");
  } else {
    launch();
    turnNotice();
  }
}

// "For the best view, turn your phone sideways": while a phone is held upright, until it is turned or closed.
function turnNotice() {
  const notice = document.querySelector(".room-turn");
  if (!notice) return;
  const KEY = "meklab-turn-notice";
  const upright = window.matchMedia(UPRIGHT_PHONE);
  let closed = false;
  try { closed = localStorage.getItem(KEY) === "closed"; } catch { /* storage blocked: shown each visit */ }
  const close = () => {
    closed = true;
    notice.hidden = true;
    try { localStorage.setItem(KEY, "closed"); } catch { /* this visit only */ }
  };
  const update = () => {
    if (!upright.matches && !notice.hidden) close();   // turned sideways: it did its job
    notice.hidden = closed || !upright.matches;
  };
  notice.querySelector(".room-turn-close")?.addEventListener("click", close);
  upright.addEventListener("change", update);
  update();
}

// ---------- the room, in meters: x across (left to right facing the screens), y up, z toward the back ----------
// Console banks follow NASA's MOCR 2 diagram, its numbered key and the Smithsonian caption: each bank is a start x
// and its positions left to right. Gaps between banks are the aisles. The trench is lowest; each row behind steps up.
const SEAT = 1.7;
const ROWS = [
  { floor: 0.0, z: -4.0, banks: [[-4.4, ["BOOSTER", "RETRO"]], [0.0, ["FDO", "GUIDO"]]] },
  { floor: 0.6, z: -1.2, banks: [[-4.4, ["SURGEON", "CAPCOM"]], [0.0, ["EECOM", "GNC", "TELMU", "CONTROL"]]] },
  { floor: 1.2, z: 1.6, banks: [[-6.1, ["INCO", "O&P", "AFLIGHT"]], [0.0, ["FLIGHT"]], [2.7, ["FAO", "NETWORK"]]] },
  { floor: 1.8, z: 4.4, banks: [[-1.7, ["PAO", "DFO"]], [2.7, ["HQ", "DOD"]]] },
];
// Meters. The five screens are 10 ft (3.05 m) tall and 60 ft (18.3 m) across, their bottom edge about 4 ft
// (1.2 m) above the trench floor, with the clock band above; the room is sized around them. Room width, depth and
// ceiling height are not documented anywhere reachable, so they are fitted to the screens and the photos.
const ROOM = { left: -10.4, right: 10.4, front: -8.6, wingLeft: -5.7, wingRight: -5.7, glass: 6.3, ceiling: 6.0 };   // mirror-symmetric, as the front wall is
const VIEWING = { floor: 2.4, back: 10.2 };
const SCREEN = { bottom: 1.2, height: 3.05 };
const CLOCK = { y: 4.85, height: 0.55, width: 1.85 };

const COLOR = {
  backdrop: 0x1f2429,
  carpet: 0x9c9478,
  riser: 0x8f8872,
  wall: 0x9a957f,
  sage: 0x5f7d63,
  sageDark: 0x4c6650,
  face: 0xaaaba0,
  desk: 0xdad9cf,
  bezel: 0x1c2023,
  handle: 0xd3d5cf,
  chair: 0x9da1a4,
  chrome: 0xbfc2c4,
  black: 0x15181a,
};
// The lamp strip on consoles that hold projects, in the project's status colour (as on the tags).
const LAMP = {
  live: { idle: 0x86b85a, hot: 0xc6ee98 },
  "in-progress": { idle: 0xd99a2b, hot: 0xffd27a },
  apollo: { idle: 0xc9c2a0, hot: 0xfff1c4 },   // the Apollo set: every position alike, no project statuses
  off: { idle: 0x2a2d2e, hot: 0x2a2d2e },      // a position with no project, in the Personal set
};

const SANS = '"Barlow Condensed", "Arial Narrow", sans-serif';

async function start() {
  const THREE = await import("./vendor/three-0.170.0.module.min.js");
  // Text is drawn into textures, so wait for the site font rather than baking in a fallback.
  await Promise.race([document.fonts.load(`600 40px ${SANS}`), new Promise((resolve) => setTimeout(resolve, 1500))]);

  const stage = section.querySelector(".mocr-stage");
  const mount = section.querySelector(".mocr-canvas");
  const masthead = document.querySelector(".masthead");
  const drawer = document.querySelector(".catalog-wrap");
  const listToggle = document.querySelector(".list-toggle");
  const drawerClose = drawer?.querySelector(".catalog-close");
  const resetButton = section.querySelector(".mocr-reset");
  // Safari's Tab skips buttons and links unless "Press Tab to highlight each item" is on, but always stops where a
  // tabindex is set. The room is nearly all buttons, so its own controls say so explicitly (the rest of the site
  // keeps Safari's usual behaviour).
  section.querySelectorAll("button, a[href], summary").forEach((element) => {
    if (!element.hasAttribute("tabindex")) element.setAttribute("tabindex", "0");
  });
  const tags = new Map([...section.querySelectorAll(".mocr-tag[data-station]")].map((tag) => [tag.dataset.station, tag]));
  // The front screens' keyboard buttons, one per group (the pointer picks the screens through the canvas).
  const screenTags = [...section.querySelectorAll(".screen-tag")];
  const panels = new Map([...section.querySelectorAll(".mocr-panel")].map((panel) => [panel.dataset.station, panel]));
  // The front screens' own views, in the Apollo set only: what each shows during the broadcast.
  // Three spots on the front wall, the same in both sets: the left wing's pair, the center screen, the right wing's pair.
  const screenPanels = new Map([...section.querySelectorAll(".screen-panel")].map((panel) => [panel.dataset.group, panel]));
  const SCREEN_GROUP = { wingL1: "left", wingL2: "left", main: "center", side: "right", wingA: "right" };
  let screenOpen = null;   // the front-wall group the camera is at, in the Apollo set
  let screenView = "about";
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const wallScreens = new Map([...section.querySelectorAll(".wall-screen")].map((element) => [element.dataset.screen, element]));
  const clockSpots = new Map([...section.querySelectorAll(".wall-clock")].map((element) => [element.dataset.clock, element]));
  const setButtons = [...section.querySelectorAll(".screen-toggle button")];
  const SET_KEY = "meklab-screens";
  let screenSet = "mine";
  try { if (localStorage.getItem(SET_KEY) === "apollo") screenSet = "apollo"; } catch { /* storage blocked: default */ }
  const dskyTag = section.querySelector(".dsky-tag");
  const dskyPanel = section.querySelector(".dsky-panel");
  const dskyFace = section.querySelector(".dsky-face");
  let dskyOpen = false;
  let mode = "projects";
  const inRoom = () => mode === "projects" || mode === "title";   // the room view: drag to look, consoles to open

  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "low-power", stencil: true });   // stencil: the hover halo
  // Phones draw at a lower resolution than their screens, so older ones stay smooth.
  const phone = Math.min(screen.width, screen.height) < 500;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, phone ? 1.5 : 2));
  renderer.setClearColor(COLOR.backdrop);
  mount.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const ambient = new THREE.HemisphereLight(0xfff8ec, 0x6b6656, 1.75);
  scene.add(ambient);
  const keyLight = new THREE.DirectionalLight(0xffffff, 0.85);
  keyLight.position.set(2, 8, 4);
  scene.add(keyLight);
  const fillLight = new THREE.DirectionalLight(0xfff1dc, 0.35);
  fillLight.position.set(-6, 5, -2);
  scene.add(fillLight);

  const camera = new THREE.PerspectiveCamera(52, 16 / 9, 0.05, 60);

  // ---------- textures drawn on canvases ----------
  function canvasTexture(width, height, draw, contextOptions = {}) {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    draw(canvas.getContext("2d", contextOptions), width, height);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;
    return texture;
  }

  // Seeded so the room looks the same on every visit.
  let seed = 7;
  const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const pick = (list) => list[Math.floor(random() * list.length)];

  function textLines(ctx, w, h, color, { top = 8, step = 9.5, height = 3, margin = 8 } = {}) {
    ctx.fillStyle = color;
    for (let y = top; y < h - margin; y += step) {
      let x = margin;
      while (x < w - margin - 4) {
        const run = 4 + Math.floor(random() * 22 * (w / 128));
        if (random() > 0.25) ctx.fillRect(x, y, Math.min(run, w - margin - x), height);
        x += run + 5;
      }
    }
  }

  // Console CRTs: light blue-white pages, deeper blue pages, and plots, as in the restored room.
  const crtTextures = [
    canvasTexture(128, 96, (ctx, w, h) => { ctx.fillStyle = "#d4e6f6"; ctx.fillRect(0, 0, w, h); textLines(ctx, w, h, "#24477f"); }),
    canvasTexture(128, 96, (ctx, w, h) => { ctx.fillStyle = "#3a6db4"; ctx.fillRect(0, 0, w, h); textLines(ctx, w, h, "#e8f1ff"); }),
    canvasTexture(128, 96, (ctx, w, h) => {
      ctx.fillStyle = "#cfe3f5"; ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = "#5b7fb3"; ctx.lineWidth = 1;
      for (let x = 14; x < w; x += 14) { ctx.beginPath(); ctx.moveTo(x, 8); ctx.lineTo(x, h - 8); ctx.stroke(); }
      for (let y = 8; y < h; y += 14) { ctx.beginPath(); ctx.moveTo(8, y); ctx.lineTo(w - 8, y); ctx.stroke(); }
      ctx.strokeStyle = "#1c3a70"; ctx.lineWidth = 2; ctx.beginPath();
      for (let x = 8; x < w - 8; x += 2) { const y = h / 2 + Math.sin(x / 12) * h * 0.25; if (x === 8) ctx.moveTo(x, y); else ctx.lineTo(x, y); }
      ctx.stroke();
    }),
    canvasTexture(128, 96, (ctx, w, h) => { ctx.fillStyle = "#c9dcef"; ctx.fillRect(0, 0, w, h); textLines(ctx, w, h, "#2c3f63", { step: 8, height: 2 }); }),
  ];

  // Push-button lamp arrays: mostly unlit, with amber, white, green, red and blue lit here and there.
  const LIT = ["#f3c650", "#f3c650", "#fbf8ea", "#fbf8ea", "#8fe08a", "#e25b4b", "#8ab8f0"];
  function buttonTexture(columns, rows, litChance) {
    return canvasTexture(columns * 12 + 8, rows * 10 + 8, (ctx, w, h) => {
      ctx.fillStyle = "#b9bdb5"; ctx.fillRect(0, 0, w, h);
      for (let row = 0; row < rows; row += 1) {
        for (let column = 0; column < columns; column += 1) {
          ctx.fillStyle = random() < litChance ? pick(LIT) : pick(["#e2e1d6", "#d6d4c6", "#9aa09a", "#7e8580"]);
          ctx.fillRect(5 + column * 12, 5 + row * 10, 9, 7);
        }
      }
    });
  }
  const buttonStrips = [0, 1, 2].map(() => buttonTexture(28, 4, 0.22));
  const buttonColumns = [0, 1, 2].map(() => buttonTexture(4, 9, 0.3));

  const grilleTexture = canvasTexture(256, 64, (ctx, w, h) => {
    ctx.fillStyle = "#7fa38c"; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#6a8b76";
    for (let x = 6; x < w - 4; x += 5) ctx.fillRect(x, 8, 2, h - 16);
  });

  // A console's name plate. The text shrinks to fit (project names run longer than call signs).
  function placardTexture(text, lit, color = "#f0b23a") {
    return canvasTexture(256, 64, (ctx, w, h) => {
      ctx.fillStyle = lit ? "#2a2416" : "#2a2f33";
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = lit ? color : "#d9dcd6";
      let size = 42;
      do { ctx.font = `600 ${size}px ${SANS}`; size -= 2; } while (ctx.measureText(text).width > w - 18 && size > 18);
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(text, w / 2, h / 2 + 2);
    });
  }
  const STATUS_TEXT = { live: "#b9e68a", "in-progress": "#f0b23a" };
  const plates = [];   // { material, mine, apollo }: each console's name plate in both screen sets

  // Wall screens. "mine" covers them with HTML, so under it they are plain dark glass. The Apollo 11 set is drawn
  // here, or made from two NASA photographs (static/apollo/SOURCES.md). Times: NASA SP-4029, Apollo 11 timeline.
  const darkGlass = (w, h) => canvasTexture(w, h, (ctx) => { ctx.fillStyle = "#0b1a1f"; ctx.fillRect(0, 0, w, h); });
  const PAPER = "#ece9dc";
  const INK = "#23241f";
  function dataPage(title, rows, columns) {
    return canvasTexture(512, 512, (ctx, w, h) => {
      ctx.fillStyle = PAPER; ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = INK;
      ctx.font = `600 22px ${SANS}`; ctx.textBaseline = "top";
      ctx.fillText(title, 22, 18);
      ctx.fillRect(22, 48, w - 44, 2);
      ctx.font = `500 17px ${SANS}`;
      rows.forEach((row, index) => row.forEach((cell, column) => {
        ctx.fillStyle = index === 0 ? "#6a6a60" : INK;
        ctx.fillText(cell, 22 + columns[column], 66 + index * 34);
      }));
    });
  }
  // The Apollo set is the evening of 13 April 1970 (Houston time): Apollo 13's fourth TV transmission (NASA's count), from inside
  // the lunar module Aquarius, GET 055:14 to 055:46:30 (NASA SP-4029). The recording (static/apollo/SOURCES.md)
  // starts at 02:27 GMT, day 104. One video feeds one canvas; the right wall screen and every console tuned to the
  // TV channel show that canvas, so they are always on the same frame, like the room's closed-circuit TV.
  const BROADCAST = { getStart: 55 * 3600 + 14 * 60, gmtStart: 104 * 86400 + 2 * 3600 + 27 * 60 };
  // A looping, muted video drawn into one canvas texture that any number of screens share, so they all show the
  // same frame. The poster stands in until the video plays (or if autoplay is refused). With mono, a second,
  // black-and-white texture follows the same frame, for the console tubes.
  function videoFeed(src, poster, width, height, { mono = false } = {}) {
    const video = Object.assign(document.createElement("video"), { muted: true, loop: true, playsInline: true, preload: "none" });
    video.src = src;
    const texture = canvasTexture(width, height, (ctx, w, h) => { ctx.fillStyle = "#050607"; ctx.fillRect(0, 0, w, h); });
    const monoTexture = mono ? canvasTexture(width, height, (ctx, w, h) => { ctx.fillStyle = "#050607"; ctx.fillRect(0, 0, w, h); }, { willReadFrequently: true }) : null;
    const draw = (source) => {
      const ctx = texture.image.getContext("2d");
      const { width: w, height: h } = texture.image;
      ctx.drawImage(source, 0, 0, w, h);
      ctx.fillStyle = "rgba(0, 0, 0, .18)";
      for (let y = 0; y < h; y += 3) ctx.fillRect(0, y, w, 1);
      texture.needsUpdate = true;
      if (monoTexture) {
        // Luma by hand (canvas filters are missing in older Safari); 320x240 is cheap at the feed's frame rate.
        const monoCtx = monoTexture.image.getContext("2d", { willReadFrequently: true });
        monoCtx.drawImage(texture.image, 0, 0);
        const frame = monoCtx.getImageData(0, 0, w, h);
        const px = frame.data;
        for (let i = 0; i < px.length; i += 4) {
          const luma = 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2];
          px[i] = px[i + 1] = px[i + 2] = luma;
        }
        monoCtx.putImageData(frame, 0, 0);
        monoTexture.needsUpdate = true;
      }
    };
    const still = new Image();
    still.addEventListener("load", () => { if (video.paused) { draw(still); requestRender(); } });
    still.src = poster;
    let running = false;
    const onFrame = () => {
      if (!running) return;
      draw(video);
      requestRender();
      if (video.requestVideoFrameCallback) video.requestVideoFrameCallback(onFrame);
      else setTimeout(onFrame, 42);
    };
    const set = (on) => {
      if (on && !running) {
        running = true;
        video.play().then(() => { if (video.requestVideoFrameCallback) video.requestVideoFrameCallback(onFrame); else onFrame(); })
          .catch(() => { running = false; });   // autoplay refused: the poster frame stays up
      } else if (!on && running) {
        running = false;
        video.pause();
      }
    };
    return { video, texture, monoTexture, set };
  }
  // Apollo 13 sent color TV, but the console monitors were black-and-white sets on the room's closed-circuit system.
  const broadcast = videoFeed("/static/apollo/apollo13-tv.mp4", "/static/apollo/apollo13-tv-poster.webp", 320, 240, { mono: true });
  const tvVideo = broadcast.video;
  const tvFeed = broadcast.texture;
  const setBroadcast = broadcast.set;
  // The Personal set's feed: 3D printing timelapses from the printer's own camera (static/feed/), on the inner
  // right-wing screen and on one tube of a few consoles that hold no project, never two side by side.
  const prints = videoFeed("/static/feed/prints-tv.mp4", "/static/feed/prints-tv-poster.webp", 320, 240);
  const PRINTS_ON = new Set(["BOOSTER", "GNC", "CONTROL", "DFO", "DOD"]);
  const broadcastSeconds = () => Math.floor(tvVideo.currentTime || 0);
  // Continents for the world map: Natural Earth 110m land (public domain), as [lon, lat] rings, drawn in once loaded.
  const worldMap = { drawInto: null };
  const apolloTextures = {
    // L1 and L2: white pages, as in every color photo of the room. Events and crew from NASA SP-4029.
    wingL1: dataPage("APOLLO 13 · MISSION EVENTS", [
      ["EVENT", "GET", "GMT"],
      ["LIFTOFF", "000:00:00", "101:19:13:00"],
      ["TRANSLUNAR INJECTION", "002:41:47", "101:21:54:47"],
      ["CSM DOCKED WITH LM", "003:19:08", "101:22:32:08"],
      ["CSM/LM EJECTED", "004:01:00", "101:23:14:00"],
      ["MCC-2 TO HYBRID", "030:40:49", "103:01:53:49"],
      ["TV TRANSMISSION", "055:14", "104:02:27"],
    ], [0, 230, 340]),
    wingL2: dataPage("APOLLO 13 · CREW AND SPACECRAFT", [
      ["", "", ""],
      ["COMMANDER", "JAMES A. LOVELL JR.", ""],
      ["CM PILOT", "JOHN L. SWIGERT JR.", ""],
      ["LM PILOT", "FRED W. HAISE JR.", ""],
      ["COMMAND MODULE", "CSM-109 ODYSSEY", ""],
      ["LUNAR MODULE", "LM-7 AQUARIUS", ""],
      ["LAUNCH VEHICLE", "SATURN V SA-508", ""],
      ["LANDING SITE", "FRA MAURO", ""],
    ], [0, 190, 0]),
    // CENTER, as in NASA photo S70-35139 during this broadcast: the "EARTH MOON TRANSIT" plot across the top (a long
    // thin loop from Earth out toward the Moon, in thousands of nautical miles) over a world map carrying the
    // parking-orbit ground tracks and the tracking stations. Continents come from static/apollo/world.json.
    main: canvasTexture(1024, 512, (ctx, w, h) => {
      ctx.fillStyle = "#050b10"; ctx.fillRect(0, 0, w, h);
      const glowLine = (color, width, blur, path) => {
        ctx.save();
        ctx.strokeStyle = color; ctx.shadowColor = color; ctx.lineCap = "round"; ctx.lineJoin = "round";
        [[width * 3.2, blur, 0.25], [width, blur / 2, 1]].forEach(([lineWidth, shadow, alpha]) => {
          ctx.globalAlpha = alpha; ctx.lineWidth = lineWidth; ctx.shadowBlur = shadow; path(); ctx.stroke();
        });
        ctx.restore();
      };
      // Transit plot: X from -20 to 200 thousand n mi, Y from -30 to 30.
      const plot = { left: 70, right: w - 40, top: 30, bottom: 160 };
      const px = (x) => plot.left + ((x + 20) / 220) * (plot.right - plot.left);
      const py = (y) => plot.top + ((30 - y) / 60) * (plot.bottom - plot.top);
      ctx.strokeStyle = "rgba(110, 190, 200, .22)"; ctx.lineWidth = 1;
      for (let x = -20; x <= 200; x += 10) { ctx.beginPath(); ctx.moveTo(px(x), plot.top); ctx.lineTo(px(x), plot.bottom); ctx.stroke(); }
      for (let y = -30; y <= 30; y += 10) { ctx.beginPath(); ctx.moveTo(plot.left, py(y)); ctx.lineTo(plot.right, py(y)); ctx.stroke(); }
      ctx.fillStyle = "rgba(200, 230, 235, .75)"; ctx.font = `500 11px ${SANS}`; ctx.textBaseline = "top";
      ctx.fillText("EARTH MOON TRANSIT", px(80), plot.top - 18);
      ctx.fillText("X KNM", px(184), plot.bottom + 4);
      [0, 50, 100, 150, 200].forEach((x) => ctx.fillText(String(x), px(x) - 8, plot.bottom + 4));
      [30, 0, -30].forEach((y) => ctx.fillText(String(y), plot.left - 26, py(y) - 6));
      // The coast out: a long thin loop leaving Earth at the left and swinging round toward the Moon's distance.
      const loop = { x: px(96), y: py(1.5), rx: (px(196) - px(-4)) / 2, ry: (py(-5) - py(8)) / 2 };
      glowLine("#f4f1e6", 1.6, 10, () => {
        ctx.beginPath();
        ctx.ellipse(loop.x, loop.y, loop.rx, loop.ry, 0, Math.PI * 0.06, Math.PI * 1.94);
      });
      // The spacecraft on the outbound leg, about 175,000 n mi out on the evening of the broadcast.
      const along = Math.acos((px(175) - loop.x) / loop.rx);
      ctx.fillStyle = "#ffffff"; ctx.shadowColor = "#ffffff"; ctx.shadowBlur = 8;
      ctx.beginPath(); ctx.arc(loop.x + loop.rx * Math.cos(along), loop.y + loop.ry * Math.sin(along), 3.5, 0, Math.PI * 2); ctx.fill(); ctx.shadowBlur = 0;

      // World map: equirectangular-ish Mercator band from 70N to 70S, centered on 25W as in the photo.
      const map = { left: 28, right: w - 28, top: 186, bottom: h - 22 };
      const mapWidth = map.right - map.left;
      const CENTER_LON = -25;
      const MAX_LAT = 70;
      const lonToX = (lon) => map.left + ((lon - CENTER_LON + 180) / 360) * mapWidth;   // unwrapped; drawn tiled
      const mercator = (lat) => Math.log(Math.tan(Math.PI / 4 + (Math.max(-MAX_LAT, Math.min(MAX_LAT, lat)) * Math.PI / 180) / 2));
      const latToY = (lat) => map.top + ((mercator(MAX_LAT) - mercator(lat)) / (2 * mercator(MAX_LAT))) * (map.bottom - map.top);
      // Draw anything in longitude several times, a map width apart, clipped to the map: no seam to cut at.
      // The ground track runs on eastward past 180, so it asks for copies further to the left.
      const tiled = (draw, copies = [-1, 0, 1]) => {
        ctx.save();
        ctx.beginPath(); ctx.rect(map.left, map.top, mapWidth, map.bottom - map.top); ctx.clip();
        copies.forEach((copy) => { ctx.save(); ctx.translate(copy * mapWidth, 0); draw(); ctx.restore(); });
        ctx.restore();
      };

      // Three revolutions from launch, since the photo shows several passes (Apollo 13 itself left Earth orbit after
      // about one and a half). Its parking orbit: inclined 32.5 degrees, about 88 minutes a revolution, from the Cape (28.5N 80.6W)
      // heading northeast. The Earth turns 0.25 degrees a minute beneath it, so each pass lies about 22 degrees west.
      const INCLINATION = 32.5 * Math.PI / 180;
      const PERIOD = 88.2;
      const startU = Math.asin(Math.sin(28.5 * Math.PI / 180) / Math.sin(INCLINATION));
      const startNode = -80.6 - Math.atan2(Math.cos(INCLINATION) * Math.sin(startU), Math.cos(startU)) * 180 / Math.PI;
      const track = [];
      for (let minute = 0; minute <= PERIOD * 3; minute += 1) {
        const u = startU + (2 * Math.PI * minute) / PERIOD;
        const lat = Math.asin(Math.sin(INCLINATION) * Math.sin(u)) * 180 / Math.PI;
        const lon = startNode + Math.atan2(Math.cos(INCLINATION) * Math.sin(u), Math.cos(u)) * 180 / Math.PI + 2 * Math.PI * Math.floor((u + Math.PI) / (2 * Math.PI)) * 180 / Math.PI - 0.25 * minute;
        track.push([lon, lat]);
      }
      // Manned Space Flight Network stations for Apollo, by their call letters.
      const STATIONS = [
        ["MIL", 28.5, -80.7], ["BDA", 32.4, -64.7], ["CYI", 27.8, -15.6], ["MAD", 40.4, -4.2], ["ACN", -7.9, -14.4],
        ["CRO", -24.9, 113.7], ["HSK", -35.6, 149.0], ["GWM", 13.3, 144.7], ["HAW", 22.1, -159.7],
        ["GDS", 35.4, -116.9], ["GYM", 27.9, -110.7], ["TEX", 27.7, -97.4],
      ];

      const drawMap = (land) => {
        ctx.fillStyle = "#06121a"; ctx.fillRect(map.left, map.top, mapWidth, map.bottom - map.top);
        if (land) {
          tiled(() => land.forEach((ring) => {
            ctx.beginPath();
            ring.forEach(([lon, lat], index) => (index ? ctx.lineTo : ctx.moveTo).call(ctx, lonToX(lon), latToY(lat)));
            ctx.closePath();
            ctx.fillStyle = "rgba(92, 150, 158, .55)"; ctx.fill();
            ctx.strokeStyle = "rgba(170, 215, 220, .55)"; ctx.lineWidth = 1; ctx.stroke();
          }));
        }
        // Grid every 10 degrees of longitude and latitude, the 30s a little brighter.
        ctx.lineWidth = 1;
        for (let lon = -180; lon < 180; lon += 10) {
          ctx.strokeStyle = lon % 30 ? "rgba(110, 190, 200, .16)" : "rgba(110, 190, 200, .32)";
          tiled(() => { ctx.beginPath(); ctx.moveTo(lonToX(lon), map.top); ctx.lineTo(lonToX(lon), map.bottom); ctx.stroke(); });
        }
        for (let lat = -70; lat <= 70; lat += 10) {
          ctx.strokeStyle = lat % 30 ? "rgba(110, 190, 200, .16)" : "rgba(110, 190, 200, .32)";
          ctx.beginPath(); ctx.moveTo(map.left, latToY(lat)); ctx.lineTo(map.right, latToY(lat)); ctx.stroke();
        }
        ctx.strokeStyle = "rgba(150, 210, 220, .5)"; ctx.strokeRect(map.left + 0.5, map.top + 0.5, mapWidth - 1, map.bottom - map.top - 1);
        ctx.fillStyle = "rgba(200, 230, 235, .7)"; ctx.font = `500 10px ${SANS}`; ctx.textBaseline = "middle";
        [60, 30, 0, -30, -60].forEach((lat) => ctx.fillText(String(Math.abs(lat)), 6, latToY(lat)));
        // Acquisition circles: where each station could see a spacecraft in the parking orbit (about 100 n mi up)
        // above its horizon, an arc of acos(R / (R + h)) from the station, about 13.6 degrees. Each circle is
        // walked on the sphere and projected, so it stretches toward the poles as the real ones did.
        const REACH = Math.acos(6378 / (6378 + 185));
        ctx.strokeStyle = "rgba(190, 235, 240, .5)"; ctx.lineWidth = 1;
        tiled(() => STATIONS.forEach(([, lat, lon]) => {
          const phi = lat * Math.PI / 180;
          ctx.beginPath();
          for (let step = 0; step <= 72; step += 1) {
            const bearing = (step / 72) * 2 * Math.PI;
            const pointLat = Math.asin(Math.sin(phi) * Math.cos(REACH) + Math.cos(phi) * Math.sin(REACH) * Math.cos(bearing));
            const pointLon = lon + Math.atan2(Math.sin(bearing) * Math.sin(REACH) * Math.cos(phi),
              Math.cos(REACH) - Math.sin(phi) * Math.sin(pointLat)) * 180 / Math.PI;   // unwrapped: the map is tiled
            const x = lonToX(pointLon); const y = latToY(pointLat * 180 / Math.PI);
            if (step) ctx.lineTo(x, y); else ctx.moveTo(x, y);
          }
          ctx.stroke();
        }));
        // Ground tracks, warm white with a glow, as on the screen in the photo.
        tiled(() => glowLine("#ffe2bd", 1.4, 8, () => {
          ctx.beginPath();
          track.forEach(([lon, lat], index) => (index ? ctx.lineTo : ctx.moveTo).call(ctx, lonToX(lon), latToY(lat)));
        }), [-4, -3, -2, -1, 0, 1]);
        // Stations: small squares with their call letters.
        ctx.font = `500 9px ${SANS}`; ctx.textBaseline = "top";
        tiled(() => STATIONS.forEach(([name, lat, lon]) => {
          const x = lonToX(lon); const y = latToY(lat);
          ctx.fillStyle = "#ffb15c"; ctx.fillRect(x - 2.5, y - 2.5, 5, 5);
          ctx.fillStyle = "rgba(255, 220, 180, .85)";
          ctx.textAlign = x > map.right - 30 ? "right" : "left";
          ctx.fillText(name, x + (x > map.right - 30 ? -4 : 4), y + 2);
          ctx.textAlign = "left";
        }));
      };
      drawMap(null);
      worldMap.drawInto = drawMap;
    }),
    // CR: dark during this broadcast (S70-35139).
    side: canvasTexture(512, 512, (ctx, w, h) => { ctx.fillStyle = "#050708"; ctx.fillRect(0, 0, w, h); }),
    // R: the broadcast, projected by the room's Eidophor.
    wingA: tvFeed,
  };
  // Continents for the world map (see worldMap above).
  fetch("/static/apollo/world.json").then((response) => (response.ok ? response.json() : null)).then((land) => {
    if (!land || !worldMap.drawInto) return;
    worldMap.drawInto(land);
    apolloTextures.main.needsUpdate = true;
    requestRender();
  }).catch(() => { /* no map file: the grid and plot stay */ });
  const mineTextures = { main: darkGlass(1024, 512), side: prints.texture, wingL1: darkGlass(512, 512), wingL2: darkGlass(512, 512), wingA: darkGlass(512, 512) };

  // The clock strip above the screens. GET 055:54:53 is when Apollo 13 reported "we've had a problem".
  function drawClock(ctx, w, h, label, value, units) {
    ctx.fillStyle = "#0e0f10"; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#ff9a3c";
    ctx.font = `600 40px ${SANS}`;
    ctx.textBaseline = "middle";
    ctx.textAlign = "center";
    ctx.fillText(`${label}  ${value}`, w / 2, h * 0.42);
    ctx.font = `500 18px ${SANS}`;
    ctx.fillText(units, w / 2 + 40, h * 0.8);
  }
  const builtAt = Date.parse(section.dataset.built || "") || Date.now();
  function sinceBuild() {
    const minutes = Math.max(0, Math.floor((Date.now() - builtAt) / 60000));
    const two = (n) => String(n).padStart(2, "0");
    return `${String(Math.floor(minutes / 1440)).padStart(3, "0")}:${two(Math.floor(minutes / 60) % 24)}:${two(minutes % 60)}`;
  }
  // GMT as the real wall clock showed it: day of the year, then hours, minutes and seconds.
  // Salt Lake City's time, through the browser's own zone data (the label follows daylight saving).
  const LOCAL = new Intl.DateTimeFormat("en-US", { timeZone: "America/Denver", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" });
  function localNow() {
    return LOCAL.format(new Date());
  }
  const ZONE = new Intl.DateTimeFormat("en-US", { timeZone: "America/Denver", timeZoneName: "short" });
  const localZone = () => ZONE.formatToParts(new Date()).find((part) => part.type === "timeZoneName")?.value || "MT";
  function gmtNow() {
    const now = new Date();
    const dayOfYear = Math.floor((now - Date.UTC(now.getUTCFullYear(), 0, 0)) / 86400000);
    const two = (n) => String(n).padStart(2, "0");
    return `${String(dayOfYear).padStart(3, "0")}:${two(now.getUTCHours())}:${two(now.getUTCMinutes())}:${two(now.getUTCSeconds())}`;
  }
  // Nine panels above the five screens. In the Apollo set: GMT, ground elapsed time counting on from a lunar surface
  // stay, and time to loss of signal on the command module's next pass behind the Moon; the photos show the rest
  // dark much of the time. A face of null is a dark panel.
  const two = (n) => String(n).padStart(2, "0");
  const hourClock = (seconds) => `${String(Math.floor(seconds / 3600)).padStart(3, "0")}:${two(Math.floor(seconds / 60) % 60)}:${two(seconds % 60)}`;
  const dayClock = (seconds) => `${String(Math.floor(seconds / 86400)).padStart(3, "0")}:${two(Math.floor(seconds / 3600) % 24)}:${two(Math.floor(seconds / 60) % 60)}:${two(seconds % 60)}`;
  // Apollo 13's planned events from the broadcast, counted down from the ground elapsed time on the GET clock.
  const getNow = () => BROADCAST.getStart + broadcastSeconds();
  const toGo = (target) => hourClock(Math.max(0, target - getNow()));
  const CLOCK_FACES = {
    gmt: { mine: () => ["GMT", gmtNow(), "DAY  HR  MIN  SEC"], apollo: () => ["GMT", dayClock(BROADCAST.gmtStart + broadcastSeconds()), "DAY  HR  MIN  SEC"] },
    pods: { mine: () => ["PODS", section.dataset.pods || "", "RUNNING IN THE CLUSTER"], apollo: () => ["GET", hourClock(BROADCAST.getStart + broadcastSeconds()), "HR  MIN  SEC"] },
    mrs: { mine: () => ["MRS", section.dataset.mrs || "", "MERGED"], apollo: () => ["MCC-4", toGo(72 * 3600 + 25 * 60), "HR  MIN  SEC TO MIDCOURSE 4"] },
    build: { mine: () => ["BUILD", sinceBuild(), "DAY  HR  MIN  SINCE PUBLISHED"], apollo: () => ["EVENT", "000:00:00", "HR  MIN  SEC"] },
    clock2: { mine: () => [localZone(), localNow(), "HR  MIN  SEC  SALT LAKE CITY"], apollo: () => ["REST", toGo(61 * 3600), "HR  MIN  SEC TO CREW REST"] },
    clock3: { mine: () => ["COMMITS", section.dataset.commits || "", "SINCE JANUARY 2026"], apollo: () => ["LOI", toGo(77 * 3600 + 25 * 60), "HR  MIN  SEC TO LUNAR ORBIT"] },
    clock5: { mine: () => ["HTTPS", section.dataset.services || "", "SERVICES IN THE CLUSTER"], apollo: () => ["LOI GET", "077:25:00", "PLANNED"] },
    clock7: { mine: () => ["TICKETS", section.dataset.tickets || "", "COMPLETED"], apollo: () => ["SPLASH", "241:04:00", "PLANNED GET"] },
    clock9: { mine: () => ["CORES", section.dataset.cores || "", "IN THE PROXMOX CLUSTER"], apollo: () => ["TIG", "000:00:00", "HR  MIN  SEC TO IGNITION"] },
  };
  const clockTextures = new Map();
  function drawClocks() {
    clockTextures.forEach((texture, id) => {
      const canvas = texture.image;
      const ctx = canvas.getContext("2d");
      const face = CLOCK_FACES[id]?.[screenSet]();
      if (face) drawClock(ctx, canvas.width, canvas.height, ...face);
      else { ctx.fillStyle = "#0e0f10"; ctx.fillRect(0, 0, canvas.width, canvas.height); }
      texture.needsUpdate = true;
    });
    clockSpots.forEach((spot, id) => { spot.dataset.blank = String(!CLOCK_FACES[id]?.[screenSet]()); });
  }
  function clockTexture(id) {
    const texture = canvasTexture(384, 100, () => {});
    clockTextures.set(id, texture);
    return texture;
  }

  const ceilingTexture = canvasTexture(256, 256, (ctx, w, h) => {
    ctx.fillStyle = "#e3e1d8"; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = "#bdbab0"; ctx.lineWidth = 2;
    for (let x = 0; x <= w; x += 64) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); }
    for (let y = 0; y <= h; y += 64) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }
    ctx.fillStyle = "#3a3c3a"; ctx.fillRect(140, 12, 40, 40);
  });
  ceilingTexture.wrapS = ceilingTexture.wrapT = THREE.RepeatWrapping;
  ceilingTexture.repeat.set(11, 9);

  // Grey wall panels below the screens and along the side walls; repeat is set per wall length.
  function wallPanels(length) {
    const texture = canvasTexture(256, 128, (ctx, w, h) => {
      ctx.fillStyle = "#8f8a76"; ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = "#7b7664";
      for (let x = 0; x < w; x += 64) ctx.fillRect(x, 0, 2, h);
    });
    texture.wrapS = THREE.RepeatWrapping;
    texture.repeat.set(length / 2, 1);
    return new THREE.MeshLambertMaterial({ map: texture });
  }

  // ---------- geometry helpers ----------
  const box = (w, h, d, material) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  const plane = (w, h, material) => new THREE.Mesh(new THREE.PlaneGeometry(w, h), material);
  const flat = (color, map = null) => new THREE.MeshLambertMaterial({ color, map });
  // The hover halo: a glow that follows a console's outline. The console's shape (a few boxes) is first drawn
  // invisibly into the stencil buffer, then three slightly larger copies are drawn only where the stencil is still
  // clear, fading outward. All of it ignores depth, so the ring shows whole even across the neighbours in
  // a bank, and it keeps the console's shape from any angle.
  const HALO_COLOR = 0xa6f25c;
  const haloMask = new THREE.MeshBasicMaterial({
    colorWrite: false, depthWrite: false, depthTest: false,
    stencilWrite: true, stencilRef: 4, stencilFunc: THREE.AlwaysStencilFunc, stencilZPass: THREE.ReplaceStencilOp,
  });
  const haloLayers = [[3, 0.03, 0.5], [2, 0.07, 0.24], [1, 0.13, 0.1]].map(([ref, grow, opacity]) => ({
    grow,
    material: new THREE.MeshBasicMaterial({
      color: HALO_COLOR, transparent: true, opacity, depthWrite: false, depthTest: false, toneMapped: false,
      // Draws where nothing nearer the console has (stencil below ref), then claims the pixel.
      stencilWrite: true, stencilRef: ref, stencilFunc: THREE.GreaterStencilFunc, stencilZPass: THREE.ReplaceStencilOp,
    }),
  }));
  const haloBox = new THREE.BoxGeometry(1, 1, 1);
  // boxes: [width, height, depth, x, y, z] in the parent's coordinates.
  const halo = (boxes) => {
    const ring = new THREE.Group();
    const add = (material, grow, order) => boxes.forEach(([w, h, d, x, y, z]) => {
      const mesh = new THREE.Mesh(haloBox, material);
      mesh.position.set(x, y, z);
      mesh.scale.set(w + grow * 2, h + grow * 2, d + grow * 2);
      mesh.renderOrder = order;
      mesh.userData.halo = true;   // never blocks the wall screens
      ring.add(mesh);
    });
    add(haloMask, 0, 20);
    haloLayers.forEach((layer, index) => add(layer.material, layer.grow, 21 + index));
    ring.visible = false;
    return ring;
  };
  const glow = (map) => new THREE.MeshBasicMaterial({ map, toneMapped: false });
  const at = (mesh, x, y, z) => { mesh.position.set(x, y, z); return mesh; };

  const materials = {
    carpet: flat(COLOR.carpet),
    riser: flat(COLOR.riser),
    wall: flat(COLOR.wall),
    black: flat(COLOR.black),
    screenFrame: flat(0x50565a),   // the brushed-metal trim around each wall screen
    sage: flat(COLOR.sage),
    sageDark: flat(COLOR.sageDark),
    grille: flat(0xffffff, grilleTexture),
    face: flat(COLOR.face),
    desk: flat(COLOR.desk),
    bezel: flat(COLOR.bezel),
    handle: flat(COLOR.handle),
    chair: flat(COLOR.chair),
    chrome: flat(COLOR.chrome),
    crt: crtTextures.map(glow),
    strips: buttonStrips.map((map) => flat(0xffffff, map)),
    columns: buttonColumns.map((map) => flat(0xffffff, map)),
    hidden: new THREE.MeshBasicMaterial({ visible: false }),
  };

  // ---------- room shell ----------
  const roomWidth = ROOM.right - ROOM.left;
  const roomMidX = (ROOM.left + ROOM.right) / 2;
  const roomDepth = VIEWING.back - ROOM.front + 1;
  scene.add(at(box(roomWidth, 0.1, roomDepth, materials.carpet), roomMidX, -0.05, (VIEWING.back + ROOM.front) / 2));
  const ceiling = plane(roomWidth, roomDepth, new THREE.MeshBasicMaterial({ map: ceilingTexture, color: 0xd9d7ce }));
  ceiling.rotation.x = Math.PI / 2;
  scene.add(at(ceiling, roomMidX, ROOM.ceiling, (VIEWING.back + ROOM.front) / 2));
  // Fluorescent fixtures in a grid (8 across, 6 deep) among the acoustic tiles and dark square vents.
  const LIGHT_ON = 0xfbfaf2;
  const LIGHT_OFF = 0x5d5c56;
  const fixtures = [];
  for (let column = 0; column < 8; column += 1) {
    for (let row = 0; row < 6; row += 1) {
      const material = new THREE.MeshBasicMaterial({ color: LIGHT_ON, toneMapped: false });
      const tileW = roomWidth / 8;
      const tileD = roomDepth / 6;
      const panel = plane(tileW * 0.45, tileD * 0.2, material);
      panel.rotation.x = Math.PI / 2;
      const z = ROOM.front - 0.5 + tileD * (row + 0.62);
      scene.add(at(panel, ROOM.left + tileW * (column + 0.27), ROOM.ceiling - 0.01, z));
      fixtures.push({ material, z, column });
    }
  }

  [ROOM.left, ROOM.right].forEach((x, side) => {
    const inward = side ? -1 : 1;
    const wing = side ? ROOM.wingRight : ROOM.wingLeft;
    const depth = VIEWING.back - wing;
    const middleZ = (VIEWING.back + wing) / 2;
    scene.add(at(box(0.2, ROOM.ceiling, depth, materials.wall), x - inward * 0.1, ROOM.ceiling / 2, middleZ));
    const panels = plane(depth, 2.4, wallPanels(depth));
    panels.rotation.y = inward * Math.PI / 2;
    scene.add(at(panels, x + inward * 0.005, 1.2, middleZ));
    // A line of mission patches high on the side walls.
    for (let patch = 0; patch < 7; patch += 1) {
      const disc = new THREE.Mesh(new THREE.CircleGeometry(0.22, 20), flat(pick([0x22386b, 0x8a2a2a, 0xe6e1cf, 0xc59a3a, 0x2f5f8a])));
      disc.rotation.y = inward * Math.PI / 2;
      scene.add(at(disc, x + inward * 0.01, 4.6, wing + 1.8 + patch * 1.9));
    }
  });

  const screenCorners = new Map();   // each named wall screen's corners, top-left clockwise
  const screenMaterials = new Map();   // each named wall screen's material, whose map the screen set switches
  const clockCorners = new Map();
  const screenMeshes = [];   // the wall screens, for clicking one in the room view
  const screenHalos = [];   // { name, ring }: one halo per screen and set, shown for the whole group it opens
  const screenVariants = new Map();   // name -> {apollo, mine}: screens drawn wider in the Personal set
  // Front: a flat center section and two angled wings, as on the floor plan. Grey panels below, screens, clocks above.
  function wallSection(x1, z1, x2, z2, screens, clocks) {
    const length = Math.hypot(x2 - x1, z2 - z1);
    const group = new THREE.Group();
    group.position.set((x1 + x2) / 2, 0, (z1 + z2) / 2);
    group.rotation.y = -Math.atan2(z2 - z1, x2 - x1);
    scene.add(group);
    group.add(at(box(length, ROOM.ceiling, 0.2, materials.wall), 0, ROOM.ceiling / 2, -0.1));
    group.add(at(plane(length, SCREEN.bottom - 0.12, wallPanels(length)), 0, (SCREEN.bottom - 0.12) / 2, 0.005));
    const screenMid = SCREEN.bottom + SCREEN.height / 2;
    group.add(at(box(length, SCREEN.height + 0.3, 0.08, materials.black), 0, screenMid, 0.04));
    let x = -(screens.reduce((sum, [width]) => sum + width, 0) + 0.1 * (screens.length - 1)) / 2;
    group.updateMatrixWorld(true);
    // A screen may have a wider Personal version (mineWidth), centred where the real one is: the right wing's single
    // 10x10 leaves half its black band empty, so in the Personal set the screen fills the band. Apollo keeps the
    // real one. Both share one material; applyScreens shows the one for the current set.
    screens.forEach(([width, name, mineWidth]) => {
      const material = glow(mineTextures[name]);
      screenMaterials.set(name, material);
      const center = x + width / 2;
      const build = (w) => {
        const left = center - w / 2;
        const parts = new THREE.Group();
        const mesh = at(plane(w, SCREEN.height, material), center, screenMid, 0.085);
        mesh.userData.screen = name;
        screenMeshes.push(mesh);
        parts.add(mesh);
        // A frame around each screen, filling half of the gap on each side, so two screens side by side read as
        // two (on the wings, where two 10x10 screens stand side by side).
        const FRAME = 0.05;
        [[w + 2 * FRAME, FRAME, center, SCREEN.bottom + SCREEN.height + FRAME / 2],
          [w + 2 * FRAME, FRAME, center, SCREEN.bottom - FRAME / 2],
          [FRAME, SCREEN.height, left - FRAME / 2, screenMid], [FRAME, SCREEN.height, left + w + FRAME / 2, screenMid]]
          .forEach(([fw, fh, fx, fy]) => parts.add(at(plane(fw, fh, materials.screenFrame), fx, fy, 0.086)));
        // The hover halo, round the screen and its frame; it lives in this set's parts, so it hides with them.
        const ring = halo([[w + 2 * FRAME, SCREEN.height + 2 * FRAME, 0.02, center, screenMid, 0.085]]);
        parts.add(ring);
        screenHalos.push({ name, ring });
        group.add(parts);
        const top = SCREEN.bottom + SCREEN.height;
        const corners = [[left, top], [left + w, top], [left + w, SCREEN.bottom], [left, SCREEN.bottom]]
          .map(([cx, cy]) => group.localToWorld(new THREE.Vector3(cx, cy, 0.09)));
        return { parts, corners };
      };
      const real = build(width);
      screenCorners.set(name, real.corners);
      if (mineWidth) screenVariants.set(name, { apollo: real, mine: build(Math.min(mineWidth, length - 0.3)) });
      x += width + 0.1;
    });
    group.add(at(box(length, CLOCK.height + 0.2, 0.08, materials.black), 0, CLOCK.y, 0.04));
    clocks.forEach(([offset, id]) => {
      const half = CLOCK.width / 2;
      const top = CLOCK.y + CLOCK.height / 2;
      const bottom = CLOCK.y - CLOCK.height / 2;
      group.add(at(plane(CLOCK.width, CLOCK.height, glow(clockTexture(id))), offset, CLOCK.y, 0.085));
      clockCorners.set(id, [[offset - half, top], [offset + half, top], [offset + half, bottom], [offset - half, bottom]]
        .map(([cx, cy]) => group.localToWorld(new THREE.Vector3(cx, cy, 0.09))));
    });
  }
  // The front wall is symmetric, as in the photos: two 10x10 ft screens on each angled wing and the 10x20 ft
  // plotting display alone on the flat center. Nine clock panels above them, three over each section.
  const centerLeft = -3.3;
  const centerRight = 3.3;
  const W = SCREEN.height;   // a 10x10 ft screen is as wide as it is tall
  const wingClocks = (ids) => [[-2.35, ids[0]], [0, ids[1]], [2.35, ids[2]]];
  wallSection(ROOM.left, ROOM.wingLeft, centerLeft, ROOM.front, [[W, "wingL1"], [W, "wingL2"]], wingClocks(["gmt", "clock2", "clock3"]));
  wallSection(centerLeft, ROOM.front, centerRight, ROOM.front, [[2 * W, "main"]], [[-2.1, "pods"], [0, "clock5"], [2.1, "mrs"]]);
  wallSection(centerRight, ROOM.front, ROOM.right, ROOM.wingRight, [[W, "side"], [W, "wingA"]], wingClocks(["clock7", "build", "clock9"]));
  drawClocks();

  // Back: the glass-fronted viewing room, raised behind the last row.
  const backFloor = ROWS[ROWS.length - 1].floor;
  const sill = VIEWING.floor + 0.9;
  scene.add(at(box(roomWidth, sill - backFloor, 0.2, materials.wall), roomMidX, backFloor + (sill - backFloor) / 2, ROOM.glass));
  // A header strip only: the camera often stands in the viewing room, where window mullions would block the view.
  scene.add(at(box(roomWidth, 0.12, 0.1, materials.black), roomMidX, ROOM.ceiling - 0.06, ROOM.glass));
  scene.add(at(box(roomWidth, VIEWING.floor, VIEWING.back - ROOM.glass, materials.riser), roomMidX, VIEWING.floor / 2, (ROOM.glass + VIEWING.back) / 2));
  scene.add(at(box(roomWidth, ROOM.ceiling, 0.2, materials.wall), roomMidX, ROOM.ceiling / 2, VIEWING.back + 0.1));

  // Tiers: each row's floor runs wall to wall from just in front of it to the glass.
  ROWS.forEach((row) => {
    if (row.floor <= 0) return;
    const front = row.z - 0.95;
    scene.add(at(box(roomWidth, row.floor, ROOM.glass - front, materials.riser), roomMidX, row.floor / 2, (front + ROOM.glass) / 2));
  });

  // ---------- consoles ----------
  // Profile, operator side toward +z: base and desk, a sloped strip of buttons, an upright face with two CRTs,
  // then a sloped green vent grille and a flat cap. Per seat: drawers under the desk and a chair.
  const stations = new Map();   // station id -> { seat position, lamp material }
  // Apollo set: each CRT shows its position's display (built in build.py's CONSOLE_DISPLAYS): a pale TV page of a
  // real format title over boxed columns of figures, the dark TV GUIDE channel list, or the spacecraft television.
  const crts = [];
  const consoleDisplays = JSON.parse(document.getElementById("console-displays")?.textContent || "{}");
  const displayCache = new Map();
  // Light-on-dark monochrome, as in S70-35139. Titles and numbers are real (build.py CONSOLE_DISPLAYS); the body of
  // a display is drawn as rows of light marks, not invented figures, except where the record gives them.
  function consolePage(draw) {
    return canvasTexture(256, 192, (ctx, w, h) => {
      ctx.fillStyle = "#05080c"; ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = "#cfe0f2"; ctx.strokeStyle = "rgba(207, 224, 242, .6)"; ctx.textBaseline = "top";
      draw(ctx, w, h);
      ctx.fillStyle = "rgba(0, 0, 0, .25)";
      for (let y = 0; y < h; y += 3) ctx.fillRect(0, y, w, 1);
    });
  }
  function header(ctx, w, title, number) {
    ctx.font = "bold 9px monospace";
    if (title) ctx.fillText(title, Math.max(6, (w - ctx.measureText(title).width) / 2), 6);
    if (number) ctx.fillText(number, w - 30, 6);
    ctx.font = "8px monospace";
    ctx.fillText("CTE 055:14:00   GET 055:14:00     SITE GDS", 8, 18);
  }
  function rows(ctx, w, h, dead) {
    for (let row = 0; row < 14; row += 1) {
      const y = 32 + row * 11;
      ctx.fillRect(8, y + 2, 30 + random() * 26, 4);
      if (dead) ctx.fillText("- - - -", 130, y);
      else [118, 168, 210].forEach((x) => { if (random() < 0.8) ctx.fillRect(x, y + 2, 18 + random() * 14, 4); });
    }
  }
  const IDLE = consolePage((ctx, w, h) => {
    for (let i = 0; i < 900; i += 1) { ctx.fillStyle = `rgba(150, 160, 170, ${0.05 + random() * 0.12})`; ctx.fillRect(random() * w, random() * h, 2, 1); }
  });
  function apolloDisplay(call, index) {
    const monitor = (consoleDisplays[call]?.monitors || [])[index] || { kind: "idle" };
    const key = `${call}:${index}`;
    if (displayCache.has(key)) return displayCache.get(key);
    let texture;
    if (monitor.kind === "tv") {
      texture = broadcast.monoTexture;
    } else if (monitor.kind === "idle") {
      texture = IDLE;
    } else if (monitor.kind === "guide") {
      texture = displayCache.get("guide") || consolePage((ctx, w, h) => {
        ctx.strokeRect(6.5, 18.5, w / 2 - 10, h - 26); ctx.strokeRect(w / 2 + 3.5, 18.5, w / 2 - 10, h - 26);
        ctx.font = "bold 10px monospace"; ctx.fillText("TV GUIDE", w / 2 - 24, 5);
        const known = [["1", "43", "FDO LNCH D"], ["12", "266", "CMC REFSMAT"], ["40", "1", "TV GUIDE"]];   // rows the record shows
        ctx.font = "8px monospace";
        for (let row = 0; row < 15; row += 1) {
          [0, 1].forEach((column) => {
            const entry = column === 0 && known[row] ? known[row] : ["", "*", "*"];
            ctx.fillText(`${String(row + 1 + column * 15).padStart(2, " ")} ${entry[1].padStart(3, " ")} ${entry[2]}`, 10 + column * (w / 2 - 3), 22 + row * 10.5);
          });
        }
      });
      displayCache.set("guide", texture);
    } else if (monitor.kind === "image") {
      texture = consolePage(() => {});
      const image = new Image();
      image.addEventListener("load", () => {
        const ctx = texture.image.getContext("2d");
        ctx.drawImage(image, 0, 0, texture.image.width, texture.image.height);
        ctx.fillStyle = "rgba(0, 0, 0, .22)";
        for (let y = 0; y < texture.image.height; y += 3) ctx.fillRect(0, y, texture.image.width, 1);
        texture.needsUpdate = true;
        requestRender();
      });
      image.src = `/static/${monitor.src}`;
    } else if (monitor.kind === "sites") {
      // Ground stations from the Apollo 13 Mission Operations Report; Goldstone (GDS) carried this broadcast.
      texture = consolePage((ctx, w) => {
        header(ctx, w, "MSFN SITE STATUS", "");
        ["ACN", "AGN", "BDA", "CRO", "CYI", "GDS", "GWM", "HAW", "HSK", "MAD", "MIL", "TEX"].forEach((site, row) => {
          ctx.fillText(site, 12, 34 + row * 12);
          ctx.fillText(site === "GDS" ? "GREEN   TV 210 FT" : "- - -", 60, 34 + row * 12);
        });
      });
    } else if (monitor.kind === "range") {
      texture = consolePage((ctx, w) => {
        header(ctx, w, "RANGE / VELOCITY", "");
        ctx.font = "bold 14px monospace";
        ctx.fillText("GET     055:21", 16, 50);
        ctx.fillText("RANGE   175000 NM", 16, 76);
        ctx.font = "8px monospace";
        ctx.fillText("AS READ BY APOLLO CONTROL", 16, 104);
      });
    } else {
      texture = consolePage((ctx, w, h) => {
        header(ctx, w, monitor.kind === "table" ? "" : monitor.title, monitor.number);
        rows(ctx, w, h, monitor.dead);
      });
    }
    displayCache.set(key, texture);
    return texture;
  }
  const dskyPoint = new THREE.Vector3();   // where the DSKY sits, in world space
  const dskyCorners = [];
  let dskyUnit = null;
  let dskyHalo = null;
  // Its face: gray case, the lamp panel at the left, the green display at the right, the keypad below.
  // The DSKY as it rests on the desk: the same face as the working one (static/dsky.js) laid over it when opened,
  // lamps, the green electroluminescent registers and the keypad, so opening it doesn't jump from a sketch.
  function drawDsky(ctx, w, h) {
    const round = (x, y, rw, rh, r, fill) => { ctx.fillStyle = fill; ctx.beginPath(); ctx.roundRect(x, y, rw, rh, r); ctx.fill(); };
    const text = (value, x, y, size, color, weight = 600) => {
      ctx.fillStyle = color; ctx.font = `${weight} ${size}px ${SANS}`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.fillText(value, x, y);
    };
    ctx.fillStyle = "#8f9496"; ctx.fillRect(0, 0, w, h);
    round(6, 6, w - 12, h - 12, 8, "#9ca1a3");
    // Status lamps, two columns.
    const top = { x: 20, y: 20, w: 208, h: 228 };
    round(top.x, top.y, top.w, top.h, 6, "#55595c");
    const LAMPS = [["UPLINK ACTY", "TEMP"], ["NO ATT", "GIMBAL LOCK"], ["STBY", "PROG"], ["KEY REL", "RESTART"], ["OPR ERR", "TRACKER"], ["", "ALT"], ["", "VEL"]];
    LAMPS.forEach((row, rowIndex) => row.forEach((label, column) => {
      const amber = ["TEMP", "GIMBAL LOCK", "PROG", "TRACKER"].includes(label);   // lit as the working face starts
      const x = top.x + 9 + column * 99; const y = top.y + 9 + rowIndex * 31;
      round(x, y, 91, 25, 3, amber ? "#dccb92" : label ? "#d6d7d0" : "#bdbdb6");
      if (label) text(label, x + 45.5, y + 13, 11, "#4a4d4b");
    }));
    // The registers.
    const el = { x: 240, y: 20, w: 220, h: 228 };
    round(el.x, el.y, el.w, el.h, 6, "#2a2e2c");
    round(el.x + 5, el.y + 5, el.w - 10, el.h - 10, 4, "#0b120c");
    const GREEN = "#a6f25c";
    const label = (value, x, y, lw) => { round(x, y, lw, 16, 2, GREEN); text(value, x + lw / 2, y + 8.5, 11, "#0b120c", 700); };
    label("PROG", el.x + 120, el.y + 14, 88);
    text("00", el.x + 178, el.y + 52, 34, GREEN, 500);
    label("VERB", el.x + 14, el.y + 78, 88); label("NOUN", el.x + 120, el.y + 78, 88);
    text("06", el.x + 58, el.y + 116, 34, GREEN, 500); text("01", el.x + 178, el.y + 116, 34, GREEN, 500);
    ["+00144", "+00045", "+01193"].forEach((value, index) => {
      const y = el.y + 140 + index * 28;
      ctx.fillStyle = "rgba(166, 242, 92, .55)"; ctx.fillRect(el.x + 14, y - 2, el.w - 28, 1.5);
      text(value, el.x + 128, y + 13, 28, GREEN, 500);
    });
    // The keypad.
    const pad = { x: 20, y: 262, w: w - 40, h: h - 282 };
    round(pad.x, pad.y, pad.w, pad.h, 6, "#55595c");
    const key = (value, x, y, kw, kh) => {
      round(x, y + 3, kw, kh, 5, "#9a9b95");
      round(x, y, kw, kh, 5, "#e6e5dd");
      const lines = value.split(" ");
      lines.forEach((line, index) => text(line, x + kw / 2, y + kh / 2 + (index - (lines.length - 1) / 2) * 16, lines.length > 1 ? 15 : 19, "#353836"));
    };
    const cell = { w: 54, h: 70, gap: 8 };
    const col = (index) => pad.x + 12 + index * (cell.w + cell.gap);
    const rowY = (index) => pad.y + 14 + index * (cell.h + cell.gap);
    key("VERB", col(0), rowY(0) + 36, cell.w, cell.h); key("NOUN", col(0), rowY(1) + 36, cell.w, cell.h);
    [["+", "-", "0"], ["7", "4", "1"], ["8", "5", "2"], ["9", "6", "3"], ["CLR", "PRO", "KEY REL"]].forEach((column, index) =>
      column.forEach((value, row) => key(value, col(index + 1), rowY(row), cell.w, cell.h)));
    key("ENTR", col(6), rowY(0) + 36, cell.w, cell.h); key("RSET", col(6), rowY(1) + 36, cell.w, cell.h);
  }
  const dskyTexture = canvasTexture(480, 544, drawDsky);
  // Redrawn once the condensed face is loaded, so the labels aren't in a fallback font.
  document.fonts?.ready.then(() => {
    drawDsky(dskyTexture.image.getContext("2d"), dskyTexture.image.width, dskyTexture.image.height);
    dskyTexture.needsUpdate = true;
    requestRender();
  });
  const pickable = [];

  function chairAt(group, x) {
    const before = group.children.length;
    group.add(at(box(0.5, 0.08, 0.48, materials.chair), x, 0.47, 1.0));
    group.add(at(box(0.48, 0.48, 0.07, materials.chair), x, 0.8, 1.24));
    group.add(at(box(0.06, 0.38, 0.06, materials.chrome), x, 0.24, 1.0));
    group.add(at(box(0.62, 0.04, 0.06, materials.chrome), x, 0.03, 1.0));
    group.add(at(box(0.06, 0.04, 0.62, materials.chrome), x, 0.03, 1.0));
    [-0.26, 0.26].forEach((offset) => group.add(at(box(0.05, 0.05, 0.4, materials.chrome), x + offset, 0.66, 1.02)));
    group.children.slice(before).forEach((part) => { part.userData.chair = true; });   // picking looks past a chair to its console
  }

  const stationId = (call) => call.toLowerCase().replace(/[^a-z]/g, "");   // "O&P" -> "op", as in build.py

  // A project's own page for a console tube it has no screenshot for, drawn from its panel: "title" (name, status,
  // pitch), "details" (pitch, highlights and stack) or "highlights" (the same without the pitch, beside a title page). Styled like the fitted screenshots, and redrawn once fonts load.
  function projectPage(panel, kind) {
    const mine = (selector) => panel.querySelector(`[data-set="mine"] ${selector}`);
    const text = (element) => (element?.textContent || "").replace(/\s+/g, " ").trim();
    const wrap = (ctx, value, x, y, width, lineHeight, maxLines) => {
      const words = value.split(" ");
      let line = "";
      let lines = 0;
      for (const word of words) {
        const next = line ? `${line} ${word}` : word;
        if (ctx.measureText(next).width > width && line) {
          if (lines === maxLines - 1) { ctx.fillText(`${line}…`, x, y + lines * lineHeight); return lines + 1; }
          ctx.fillText(line, x, y + lines * lineHeight);
          line = word;
          lines += 1;
        } else line = next;
      }
      if (line) { ctx.fillText(line, x, y + lines * lineHeight); lines += 1; }
      return lines;
    };
    const draw = (ctx, w, h) => {
      ctx.fillStyle = "#07111c"; ctx.fillRect(0, 0, w, h);
      ctx.textBaseline = "top";
      const left = 44;
      const width = w - 88;
      if (kind === "title") {
        ctx.fillStyle = "#ffd27a"; ctx.font = `600 22px ${SANS}`;
        ctx.fillText(`${text(mine(".stamp")).toUpperCase()}   ${text(mine(".since")).toUpperCase()}`, left, 70);
        ctx.fillStyle = "#f2f7ff"; ctx.font = `600 56px ${SANS}`;
        const titleLines = wrap(ctx, text(panel.querySelector("h2")), left, 108, width, 60, 2);
        ctx.fillStyle = "#cfe0f2"; ctx.font = `500 28px ${SANS}`;
        wrap(ctx, text(mine(".mocr-pitch")), left, 128 + titleLines * 60, width, 36, 5);
      } else {
        ctx.fillStyle = "#8fb8e6"; ctx.font = `600 22px ${SANS}`;
        ctx.fillText(text(panel.querySelector("h2")).toUpperCase(), left, 46);
        let y = 92;
        if (kind === "details") {   // "highlights" sits beside the title page, which already has the pitch
          ctx.fillStyle = "#f2f7ff"; ctx.font = `600 30px ${SANS}`;
          y = 84 + wrap(ctx, text(mine(".mocr-pitch")), left, 84, width, 36, 3) * 36 + 18;
          ctx.fillStyle = "rgba(143, 184, 230, .35)"; ctx.fillRect(left, y - 10, width, 1.5);
        }
        ctx.font = `500 25px ${SANS}`;
        panel.querySelectorAll('.placard [data-set="mine"] .ticks li').forEach((item) => {
          if (y > h - 110) return;
          ctx.fillStyle = "#ffd27a"; ctx.fillRect(left, y + 11, 8, 8);
          ctx.fillStyle = "#e6eef8";
          y += wrap(ctx, text(item), left + 22, y, width - 22, 31, 3) * 31 + 14;
        });
        const stack = text(mine(".stack"));
        if (stack) { ctx.fillStyle = "#8fb8e6"; ctx.font = `500 21px ${SANS}`; wrap(ctx, stack, left, h - 74, width, 26, 2); }
      }
      ctx.fillStyle = "rgba(12, 28, 52, 0.12)";
      for (let y = 0; y < h; y += 4) ctx.fillRect(0, y, w, 1);
    };
    const texture = canvasTexture(640, 480, draw);
    document.fonts?.ready.then(() => { draw(texture.image.getContext("2d"), 640, 480); texture.needsUpdate = true; requestRender(); });
    return texture;
  }

  // A screenshot on a console CRT, lightly tinted and scanlined to sit with the room's 1969 displays. The full-size
  // shot is fitted whole into the 4:3 tube (dark bars above and below a 16:10 page) rather than cropped. The
  // generated page shows until the image arrives, and stays if it never does.
  function screenshotMaterial(url, generated) {
    const material = glow(generated.map);
    const image = new Image();
    image.addEventListener("load", () => {
      const loaded = canvasTexture(640, 480, (ctx, w, h) => {
        ctx.fillStyle = "#0b0f14"; ctx.fillRect(0, 0, w, h);
        const scale = Math.min(w / image.naturalWidth, h / image.naturalHeight);
        const drawnWidth = image.naturalWidth * scale;
        const drawnHeight = image.naturalHeight * scale;
        ctx.imageSmoothingQuality = "high";
        ctx.drawImage(image, (w - drawnWidth) / 2, (h - drawnHeight) / 2, drawnWidth, drawnHeight);
        ctx.globalCompositeOperation = "multiply";
        ctx.fillStyle = "#e2ecf7";
        ctx.fillRect(0, 0, w, h);
        ctx.globalCompositeOperation = "source-over";
        ctx.fillStyle = "rgba(12, 28, 52, 0.12)";
        for (let y = 0; y < h; y += 4) ctx.fillRect(0, y, w, 1);
        const vignette = ctx.createRadialGradient(w / 2, h / 2, h * 0.35, w / 2, h / 2, w * 0.72);
        vignette.addColorStop(0, "rgba(0, 0, 0, 0)");
        vignette.addColorStop(1, "rgba(0, 0, 0, 0.4)");
        ctx.fillStyle = vignette;
        ctx.fillRect(0, 0, w, h);
      });
      material.userData.mineMap = loaded;   // shown in my screen set; the Apollo set keeps its display
      if (screenSet === "mine") material.map = loaded;
      material.needsUpdate = true;
      requestRender();
    });
    image.src = url;
    return material;
  }

  // The wall screens are HTML laid over the scene, so nothing in the room can cover them by itself. Each frame,
  // rays from the camera to points along every screen find where the consoles stand in front of it, and the HTML is
  // clipped to the part left visible (consoles block from below, so each column needs only the height they reach).
  const occluders = [];   // the console banks: chairs, desks, uprights
  const occlusionRay = new THREE.Raycaster();
  const rayTarget = new THREE.Vector3();
  const blocks = (hit) => hit.object.visible && hit.object.material?.visible !== false && !hit.object.userData.halo
    && hit.object.parent?.visible !== false;
  const within = (object, group) => { for (let node = object; node; node = node.parent) if (node === group) return true; return false; };
  function hidden(point, own = null) {
    rayTarget.copy(point).sub(camera.position);
    const distance = rayTarget.length();
    occlusionRay.set(camera.position, rayTarget.divideScalar(distance));
    occlusionRay.far = distance - 0.05;
    return occlusionRay.intersectObjects(occluders, true).some((hit) => blocks(hit) && !(own && within(hit.object, own)));
  }
  const COLUMNS = 14;
  const columnBottom = new THREE.Vector3();
  const columnTop = new THREE.Vector3();
  const probe = new THREE.Vector3();
  // A clip-path for a screen with corners [top-left, top-right, bottom-right, bottom-left], or "" when nothing covers it.
  // own: a console bank to leave out, for overlays on that console's own face (the button strip dips into its desk).
  function visiblePart([topLeft, topRight, bottomRight, bottomLeft], own = null) {
    const cuts = [];
    let covered = false;
    for (let column = 0; column <= COLUMNS; column += 1) {
      const u = column / COLUMNS;
      columnBottom.lerpVectors(bottomLeft, bottomRight, u);
      columnTop.lerpVectors(topLeft, topRight, u);
      if (!hidden(columnBottom, own)) { cuts.push(0); continue; }
      covered = true;
      if (hidden(columnTop, own)) { cuts.push(1); continue; }
      let low = 0;
      let high = 1;
      for (let step = 0; step < 6; step += 1) {
        const middle = (low + high) / 2;
        if (hidden(probe.lerpVectors(columnBottom, columnTop, middle), own)) low = middle; else high = middle;
      }
      cuts.push(high);
    }
    if (!covered) return "";
    const edge = cuts.map((cut, column) => `${((column / COLUMNS) * 100).toFixed(2)}% ${((1 - cut) * 100).toFixed(2)}%`).reverse();
    return `polygon(0% 0%, 100% 0%, ${edge.join(", ")})`;
  }

  function bank(row, startX, calls, variant, turn = 0) {
    const width = calls.length * SEAT;
    const group = new THREE.Group();
    group.position.set(startX + width / 2, row.floor, row.z);
    group.rotation.y = turn;
    scene.add(group);
    occluders.push(group);

    group.add(at(box(width, 0.7, 0.75, materials.sage), 0, 0.35, -0.12));
    group.add(at(box(width, 0.04, 0.62, materials.desk), 0, 0.72, 0.17));
    const strip = at(box(width, 0.04, 0.26, materials.face), 0, 0.8, -0.2);
    strip.rotation.x = 0.55;
    group.add(strip);
    group.add(at(box(width, 0.46, 0.1, materials.face), 0, 1.06, -0.36));
    const grille = at(box(width, 0.04, 0.4, materials.grille), 0, 1.36, -0.52);
    grille.rotation.x = 0.42;
    group.add(grille);
    group.add(at(box(width, 0.8, 0.34, materials.sage), 0, 0.95, -0.6));
    group.add(at(box(width + 0.02, 0.05, 0.5, materials.sageDark), 0, 1.45, -0.6));
    // End panels follow the stepped profile: desk-height across the full depth, full height only at the back.
    [-1, 1].forEach((side) => {
      group.add(at(box(0.06, 0.76, 1.25, materials.sageDark), side * (width / 2 + 0.03), 0.38, -0.27));
      group.add(at(box(0.06, 0.72, 0.6, materials.sageDark), side * (width / 2 + 0.03), 1.11, -0.57));
    });

    calls.forEach((call, index) => {
      const x = -width / 2 + SEAT * (index + 0.5);
      const id = stationId(call);
      const interactive = panels.has(id);   // every position opens in the Apollo set
      const hasProject = Boolean(panels.get(id)?.dataset.project);   // only these open in the Personal set

      // Upright face: two CRTs in black bezels, lamp columns beside and between them. A project's screenshots,
      // where it has them, replace the generated pages on its own console.
      const screens = hasProject ? [panels.get(id).dataset.screen, panels.get(id).dataset.screenSecond] : [];
      [-0.42, 0.42].forEach((offset, screenIndex) => {
        group.add(at(box(0.46, 0.36, 0.04, materials.bezel), x + offset, 1.06, -0.3));
        const filler = materials.crt[Math.floor(random() * 4)];
        // A project console with fewer shots than tubes shows its own page there, not a filler display.
        const generated = hasProject && !screens[screenIndex]
          ? { map: projectPage(panels.get(id), screens[0] ? "details" : ["title", "highlights"][screenIndex]) } : filler;
        const mineMaterial = screens[screenIndex] ? screenshotMaterial(screens[screenIndex], generated) : generated;
        // One material per CRT, its map swapped by the screen set: the project (or a generated page) in mine, the
        // position's real display format in Apollo.
        const material = mineMaterial === generated ? glow(generated.map) : mineMaterial;
        const mineFeed = !hasProject && PRINTS_ON.has(call) && screenIndex === 1;
        const crt = { material, generatedMap: mineFeed ? prints.texture : generated.map, apollo: apolloDisplay(call, screenIndex) };
        crts.push(crt);
        material.map = screenSet === "apollo" ? crt.apollo : crt.generatedMap;
        group.add(at(plane(0.37, 0.28, material), x + offset, 1.06, -0.278));
      });
      group.add(at(plane(0.26, 0.4, materials.columns[index % 3]), x, 1.06, -0.308));
      [-0.77, 0.77].forEach((offset) => group.add(at(plane(0.13, 0.4, materials.columns[(index + 1) % 3]), x + offset, 1.06, -0.308)));
      // Sloped button strip above the desk, lying on the strip's top face.
      const keys = at(plane(SEAT - 0.12, 0.22, materials.strips[(index + variant) % 3]), x, 0.8, -0.2);
      keys.rotation.x = 0.55 - Math.PI / 2;
      keys.translateZ(0.021);
      group.add(keys);
      // Drawers under the desk, at the left of each seat.
      const pedestalX = x - SEAT / 2 + 0.3;
      group.add(at(box(0.42, 0.66, 0.5, materials.sageDark), pedestalX, 0.35, 0.2));
      [0.18, 0.38, 0.57].forEach((y) => group.add(at(box(0.16, 0.025, 0.02, materials.handle), pedestalX, y, 0.46)));
      chairAt(group, x + 0.12);

      if (call === "GUIDO" && dskyPanel) {
        // The DSKY, lying flat on the desk at the right of the seat, its top edge toward the console.
        // The face only on top (the box's +z side, which faces up once it's laid flat); the rest is a metal case.
        const caseMetal = flat(0x8a8f92);
        const unit = at(box(0.3, 0.34, 0.05, [caseMetal, caseMetal, caseMetal, caseMetal, flat(0xffffff, dskyTexture), caseMetal]), x + 0.5, 0.765, 0.2);
        unit.rotation.x = -Math.PI / 2;
        unit.userData.dsky = true;
        group.add(unit);
        pickable.push(unit);
        group.updateMatrixWorld(true);
        dskyPoint.copy(unit.getWorldPosition(new THREE.Vector3()));
        dskyUnit = unit;
        dskyHalo = halo([[0.3, 0.05, 0.34, x + 0.5, 0.765, 0.2]]);
        group.add(dskyHalo);
        // The face, as the operator sees it from the chair: top edge toward the console.
        dskyCorners.push(...[[-0.15, 0.17], [0.15, 0.17], [0.15, -0.17], [-0.15, -0.17]]
          .map(([cx, cy]) => unit.localToWorld(new THREE.Vector3(cx, cy, 0.026))));
      }
      // Position name on top: in the Personal set lit where a station holds a project, in the Apollo set everywhere.
      const plate = {
        apollo: placardTexture(call, interactive),
        mine: hasProject
          ? placardTexture(panels.get(id).dataset.short, true, STATUS_TEXT[panels.get(id).dataset.status])
          : placardTexture("", false),
      };
      plate.material = glow(plate[screenSet]);
      plates.push(plate);
      group.add(at(plane(0.52, 0.13, plate.material), x, 1.555, -0.36));
      if (interactive) {
        const colors = { mine: hasProject ? LAMP[panels.get(id).dataset.status] || LAMP["in-progress"] : LAMP.off, apollo: LAMP.apollo };
        const lamp = new THREE.MeshBasicMaterial({ color: colors[screenSet].idle, toneMapped: false });
        group.add(at(box(SEAT - 0.5, 0.022, 0.02, lamp), x, 1.465, -0.345));
        // This seat's slice of the bank: pedestal and desk, the upright face and its top, and the name plate.
        const stationHalo = halo([[SEAT, 0.74, 0.88, x, 0.37, -0.05], [SEAT, 0.8, 0.44, x, 1.06, -0.55], [0.52, 0.13, 0.04, x, 1.555, -0.36]]);
        group.add(stationHalo);
        const target = at(box(SEAT, 1.6, 1.4, materials.hidden), x, 0.8, -0.15);
        target.userData.station = id;
        group.add(target);
        pickable.push(target);
        group.updateMatrixWorld(true);
        const corners = (cx, cy, w, h, z, tilt = 0) => [[-w / 2, h / 2], [w / 2, h / 2], [w / 2, -h / 2], [-w / 2, -h / 2]]
          .map(([dx, dy]) => group.localToWorld(new THREE.Vector3(cx + dx, cy + dy * Math.cos(tilt), z - dy * Math.sin(tilt))));
        stations.set(id, {
          seat: new THREE.Vector3(group.position.x + x, row.floor, row.z), lamp, colors, halo: stationHalo, bank: group,
          parts: {
            left: corners(x - 0.42, 1.06, 0.37, 0.28, -0.276),
            right: corners(x + 0.42, 1.06, 0.37, 0.28, -0.276),
            keys: corners(x, 0.81, 1.16, 0.2, -0.2, 0.55),   // the middle of the strip, inside the view
            placard: corners(x, 1.06, 0.34, 0.36, -0.276),   // between the two bezels, as tall as they are
            plate: corners(x, 1.555, 0.52, 0.13, -0.355),
          },
        });
      }
    });
  }

  ROWS.forEach((row, rowIndex) => row.banks.forEach(([startX, calls]) => bank(row, startX, calls, rowIndex)));

  // ---------- camera: an orbit around the room's center, kept inside the walls ----------
  const ORBIT_TARGET = new THREE.Vector3(0.4, 1.4, -2.2);   // the home orbit point
  const orbitTarget = ORBIT_TARGET.clone();   // where the camera orbits now: panning moves it, Reset view brings it home
  const ORBIT_HOME = { azimuth: -0.55, elevation: 0.34, radius: 13.5 };   // back-left corner, like the 1968 photo
  const ORBIT_LIMITS = { elevation: [0.2, 1.2], radius: [1.5, 15] };   // close enough to read a wall screen
  const INSIDE = {
    min: new THREE.Vector3(ROOM.left + 0.35, 0.4, Math.max(ROOM.wingLeft, ROOM.wingRight) + 0.4),
    max: new THREE.Vector3(ROOM.right - 0.35, ROOM.ceiling - 0.3, VIEWING.back - 0.5),   // the viewing room is open to the camera
  };
  const orbit = { ...ORBIT_HOME };

  // The floor under a point: the trench, a row's step, or the viewing room behind the glass (whose lower wall runs up to
  // the window sill). The camera stays a little above it, so a turn never swings it under a tier.
  const SILL = VIEWING.floor + 0.9;
  function floorAt(z) {
    if (z > ROOM.glass - 0.35) return z < ROOM.glass + 0.35 ? SILL : VIEWING.floor;
    let floor = 0;
    ROWS.forEach((row) => { if (z > row.z - 0.95 - 0.3) floor = Math.max(floor, row.floor); });
    return floor;
  }
  const rayPoint = new THREE.Vector3();
  function distanceToWalls(origin, direction, floors = false) {
    let limit = Infinity;
    ["x", "y", "z"].forEach((axis) => {
      if (direction[axis] > 1e-6) limit = Math.min(limit, (INSIDE.max[axis] - origin[axis]) / direction[axis]);
      else if (direction[axis] < -1e-6) limit = Math.min(limit, (INSIDE.min[axis] - origin[axis]) / direction[axis]);
    });
    if (!floors) return limit;
    // The orbit camera then walks out along the ray and stops short of the first step, riser or sill it would pass
    // under (once it's above the floor: an orbit point low on a step still gets its camera out from under it).
    const step = 0.05;
    let clear = origin.y >= floorAt(origin.z) + 0.4;
    for (let t = step; t < limit; t += step) {
      rayPoint.copy(origin).addScaledVector(direction, t);
      const above = rayPoint.y >= floorAt(rayPoint.z) + 0.4;
      if (clear && !above) return t - step;
      clear ||= above;
    }
    return limit;
  }

  function orbitPose() {
    const direction = new THREE.Vector3(
      Math.cos(orbit.elevation) * Math.sin(orbit.azimuth),
      Math.sin(orbit.elevation),
      Math.cos(orbit.elevation) * Math.cos(orbit.azimuth),
    );
    const radius = Math.min(orbit.radius, distanceToWalls(orbitTarget, direction, true));
    return { position: orbitTarget.clone().addScaledVector(direction, radius), target: orbitTarget.clone(), shift: 0 };
  }

  // An open project: square-on to its console, both CRTs and the button strip filling the window.
  function consolePose(id) {
    const { left, right, keys } = stations.get(id).parts;
    const center = left[0].clone().add(right[1]).multiplyScalar(0.5);
    center.y = (left[0].y + keys[3].y) / 2;
    const width = right[1].distanceTo(left[0]) + 0.1;
    const height = left[0].y - keys[3].y + 0.06;
    // A tall window has to stand well back to fit both tubes across, which would put it inside the row behind; it
    // rises instead and looks down over that row.
    const tall = stage.clientWidth < stage.clientHeight;
    return fitPose({ center, normal: new THREE.Vector3(0, 0, 1), width, height }, 0.96, 0.78, tall ? 1.9 : 0.04, tall ? 1.9 : 0.04);
  }
  // The DSKY: looking down on it from just in front of the chair, its face filling most of the window's height.
  function dskyPose() {
    const center = dskyCorners[0].clone().add(dskyCorners[2]).multiplyScalar(0.5);
    return fitPose({ center, normal: new THREE.Vector3(0, 0.93, 0.37).normalize(), width: 0.3, height: 0.34 }, 0.7, 0.78, 0, 0);
  }
  function poseFor(id) {
    const seat = stations.get(id).seat;
    return {
      // Standing just behind the chair, looking over the console toward the wall screens.
      position: new THREE.Vector3(seat.x, seat.y + 1.7, seat.z + 1.5),
      target: new THREE.Vector3(seat.x * 0.8 + 0.1, seat.y + 1.25, seat.z - 7),
      shift: 1,
    };
  }

  // The title shot: square-on to the big screen from behind the front rows, so the consoles sit below it.
  // About: pushed in until both center screens fill the width. Both are fitted to the window's shape.
  // A window taller than it's wide gets a wider lens, so the room still fits across; the fitted shots read it live.
  const fovFor = (aspect) => (aspect < 1 ? 72 : 52);
  const halfFov = () => Math.tan((camera.fov * Math.PI) / 360);
  // Screens in one call lie in one wall section, so they share a plane: corners are top-left, top-right,
  // bottom-right, bottom-left, and the normal points into the room.
  function screenBox(names) {
    const corners = names.map((name) => screenCorners.get(name));
    const topLeft = corners[0][0];
    const topRight = corners[corners.length - 1][1];
    const bottomLeft = corners[0][3];
    const across = topRight.clone().sub(topLeft);
    const down = bottomLeft.clone().sub(topLeft);
    const center = topLeft.clone().addScaledVector(across, 0.5).addScaledVector(down, 0.5);
    const normal = down.clone().cross(across).normalize();
    return { center, normal, width: across.length(), height: down.length() };
  }
  function wallPose(names, widthShare, heightShare, lift, tilt) {
    return fitPose(screenBox(names), widthShare, heightShare, lift, tilt);
  }
  // The masthead covers the top of the window, so fitted shots aim a little low to center in what is left.
  function fitPose({ center, normal, width, height }, widthShare, heightShare, lift, tilt) {
    const aspect = Math.max(stage.clientWidth, 1) / Math.max(stage.clientHeight, 1);
    const wanted = Math.max(width / (widthShare * 2 * halfFov() * aspect), height / (heightShare * 2 * halfFov()));
    const room = distanceToWalls(center.clone().addScaledVector(normal, 0.2), normal) + 0.2;
    const distance = Math.min(wanted, room);
    const position = center.clone().addScaledVector(normal, distance);
    position.y += lift;
    return { position, target: new THREE.Vector3(center.x, center.y + lift - tilt, center.z), shift: 0 };
  }
  // The landing view is the overview: the whole room from the back corner, the name on the big screen.
  // A tall window looks at the wall more squarely, so the name screen isn't cut off at the side.
  const ORBIT_HOME_TALL = { azimuth: -0.12, elevation: 0.3, radius: 15 };
  const homeOrbit = () => (stage.clientWidth < stage.clientHeight ? ORBIT_HOME_TALL : ORBIT_HOME);
  const titlePose = () => {
    Object.assign(orbit, homeOrbit());
    orbitTarget.copy(ORBIT_TARGET);
    return orbitPose();
  };
  // About fills the center screen; the portrait is part of it.
  const aboutPose = () => wallPose(["main"], 0.96, 0.7, 0.12, 0.12);
  const homelabPose = () => wallPose(["side", "wingA"], 0.88, 0.6, 0.12, 0.12);
  const resumePose = () => wallPose(["wingL1", "wingL2"], 0.88, 0.6, 0.12, 0.12);
  // The same three camera spots serve both sets: Résumé / About / Homelab in Personal, the screens' views in Apollo.
  const WALL_SPOTS = { left: () => resumePose(), center: () => aboutPose(), right: () => homelabPose() };
  const WALL_POSES = { title: () => titlePose(), about: () => aboutPose(), homelab: () => homelabPose(), resume: () => resumePose() };
  const poseForMode = (name) => (WALL_POSES[name] ? WALL_POSES[name]() : orbitPose());

  const home = orbitPose();
  const view = { position: home.position.clone(), target: home.target.clone(), shift: 0 };

  // ---------- rendering ----------
  const size = { width: 1, height: 1, top: 0 };   // top: where the masthead ends, in stage pixels
  let pendingFrame = 0;
  const requestRender = () => { if (!pendingFrame) pendingFrame = requestAnimationFrame(renderFrame); };

  function panelWidth() {
    const panel = [...panels.values()].find((element) => !element.hidden);
    return panel ? panel.offsetWidth : Math.min(size.width * 0.42, 24 * 16);
  }

  function renderFrame(now) {
    pendingFrame = 0;
    stepTween(now);
    camera.position.copy(view.position);
    camera.lookAt(view.target);
    const offset = (view.shift * panelWidth()) / 2;
    if (offset > 0.5) camera.setViewOffset(size.width, size.height, offset, 0, size.width, size.height);
    else camera.clearViewOffset();
    renderer.render(scene, camera);
    placeWalls();
    placeTour();
  }

  const corner = new THREE.Vector3();
  // HTML laid onto a 3D rectangle. Each element keeps a fixed CSS size (its base height, and the rectangle's own
  // proportions), and a projective matrix3d maps its corners onto the rectangle's four projected corners, so text
  // sits in perspective on angled screens too. Returns false when any corner is behind the camera.
  const BASE = new WeakMap();   // element -> { width, height, ratio }
  // Safari draws transformed HTML at its CSS size and then scales the picture, so text stretched past its base size
  // blurs. Once the camera stops, a console's parts shown larger than their base grow the base to match (never below
  // the default): their font sizes are fractions of --h, so the layout keeps its proportions and only the drawing gets
  // sharper. Only the console parts: the DSKY's type is clamped in px and the wall screens hold px-sized charts, so
  // those would lay out differently, and a console view always fits the window while a wall screen can be zoomed huge.
  function sizeFor(element, points, baseHeight, shownHeight = 0) {
    // Re-measured when the shape changes: the right-wing screen is wider in the Personal set.
    const ratio = points[0].distanceTo(points[1]) / points[0].distanceTo(points[3]);
    const old = BASE.get(element);
    let height = old && Math.abs(old.ratio - ratio) <= 0.001 ? old.height : baseHeight;
    if (!tween && shownHeight > 0) {
      const fitted = Math.max(baseHeight, Math.min(2 * size.height, Math.round(shownHeight / 10) * 10));
      if (Math.abs(fitted - height) / height > 0.08) height = fitted;
    }
    if (!old || old.height !== height || Math.abs(old.ratio - ratio) > 0.001) {
      const scrolled = old && element.scrollTop ? element.scrollTop / old.height : 0;
      BASE.set(element, { width: height * ratio, height, ratio });
      element.style.width = `${(height * ratio).toFixed(1)}px`;
      element.style.height = `${height}px`;
      element.style.setProperty("--h", `${height}px`);
      if (scrolled) element.scrollTop = scrolled * height;
    }
    return BASE.get(element);
  }
  function layOver(element, points, baseHeight, grow = false) {
    const screen = [];
    for (const point of points) {
      corner.copy(point).applyMatrix4(camera.matrixWorldInverse);
      if (corner.z > -camera.near) return false;
      corner.copy(point).project(camera);
      screen.push([(corner.x * 0.5 + 0.5) * size.width, (-corner.y * 0.5 + 0.5) * size.height]);
    }
    // How tall it shows: the mean of its two side edges, in CSS pixels.
    const shown = (Math.hypot(screen[3][0] - screen[0][0], screen[3][1] - screen[0][1])
      + Math.hypot(screen[2][0] - screen[1][0], screen[2][1] - screen[1][1])) / 2;
    const { width, height } = sizeFor(element, points, baseHeight, grow ? shown : 0);
    // Unit square to quad (Heckbert), then scaled from the element's own pixel size.
    const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = screen;
    const sx = x0 - x1 + x2 - x3;
    const sy = y0 - y1 + y2 - y3;
    let g = 0;
    let h = 0;
    if (Math.abs(sx) > 1e-9 || Math.abs(sy) > 1e-9) {
      const dx1 = x1 - x2; const dx2 = x3 - x2; const dy1 = y1 - y2; const dy2 = y3 - y2;
      const den = dx1 * dy2 - dx2 * dy1;
      g = (sx * dy2 - dx2 * sy) / den;
      h = (dx1 * sy - sx * dy1) / den;
    }
    const a = x1 - x0 + g * x1; const b = x3 - x0 + h * x3;
    const d = y1 - y0 + g * y1; const e = y3 - y0 + h * y3;
    const m = [a / width, d / width, 0, g / width, b / height, e / height, 0, h / height, 0, 0, 1, 0, x0, y0, 0, 1];
    element.style.transform = `matrix3d(${m.map((value) => value.toFixed(6)).join(",")})`;
    return true;
  }
  // The clocks' hover targets only need their on-screen box.
  function boxOver(element, points) {
    let left = Infinity; let right = -Infinity; let top = Infinity; let bottom = -Infinity;
    for (const point of points) {
      corner.copy(point).project(camera);
      if (corner.z > 1) return false;
      const x = (corner.x * 0.5 + 0.5) * size.width;
      const y = (-corner.y * 0.5 + 0.5) * size.height;
      left = Math.min(left, x); right = Math.max(right, x); top = Math.min(top, y); bottom = Math.max(bottom, y);
    }
    element.style.transform = `translate(${left.toFixed(1)}px, ${top.toFixed(1)}px)`;
    element.style.width = `${(right - left).toFixed(1)}px`;
    element.style.height = `${(bottom - top).toFixed(1)}px`;
    return true;
  }
  function placeWalls() {
    wallScreens.forEach((element, name) => {
      const corners = screenCorners.get(name);
      const onScreen = layOver(element, corners, 600);
      element.classList.toggle("behind", !onScreen);
      if (onScreen && !element.classList.contains("off")) element.style.clipPath = visiblePart(corners);
    });
    clockSpots.forEach((element, id) => {
      const visible = !current && element.dataset.blank !== "true" && boxOver(element, clockCorners.get(id));
      if (element.hidden === visible) element.hidden = !visible;
    });
    // Every console panel on screen (two while flying from one console to the next).
    panels.forEach((panel, id) => {
      if (panel.hidden) return;
      const { parts, bank: ownBank } = stations.get(id);
      panel.querySelectorAll("[data-part]").forEach((element) => {
        const corners = parts[element.dataset.part];
        const onScreen = layOver(element, corners, element.dataset.part === "keys" ? 130 : 320, true);
        element.classList.toggle("behind", !onScreen);
        // Flying in from across the room, the consoles in between cover these too.
        if (onScreen) element.style.clipPath = visiblePart(corners, ownBank);
      });
    });
    // The plate buttons: their on-screen box, only in the room view.
    tags.forEach((tag, id) => {
      const visible = inRoom() && !current && !dskyOpen && !screenOpen && boxOver(tag, stations.get(id).parts.plate);
      tag.classList.toggle("offscreen", !visible);
    });
    screenTags.forEach((button) => {
      const points = Object.keys(SCREEN_GROUP).filter((name) => SCREEN_GROUP[name] === button.dataset.screenGroup)
        .flatMap((name) => screenCorners.get(name) || []);
      const visible = inRoom() && !current && !dskyOpen && !screenOpen && points.length > 0 && boxOver(button, points);
      button.classList.toggle("offscreen", !visible);
    });
    if (screenOpen) {
      screenPanels.get(screenOpen).querySelectorAll(".screen-about").forEach((about) => {
        const corners = screenCorners.get(about.dataset.screen);
        const onScreen = layOver(about, corners, 600);
        about.classList.toggle("behind", !onScreen);
        if (onScreen) about.style.clipPath = visiblePart(corners);
      });
    }
    if (dskyOpen) {
      const onScreen = layOver(dskyFace, dskyCorners, 520);
      dskyFace.classList.toggle("behind", !onScreen);
      if (onScreen) dskyFace.style.clipPath = visiblePart(dskyCorners, dskyUnit?.parent);
    }
  }

  new ResizeObserver(() => {
    size.width = Math.max(1, stage.clientWidth);
    size.height = Math.max(1, stage.clientHeight);
    size.top = masthead ? masthead.getBoundingClientRect().bottom - stage.getBoundingClientRect().top : 0;
    renderer.setSize(size.width, size.height, false);
    camera.aspect = size.width / size.height;
    camera.fov = fovFor(camera.aspect);
    camera.updateProjectionMatrix();
    if (!inRoom() && !tween) flyTo(poseForMode(mode), true);   // the wall shots are fitted to the window
    requestRender();
  }).observe(stage);

  // ---------- camera moves ----------
  let tween = null;
  const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

  function flyTo(pose, instant = false) {
    if (instant || reduceMotion) {
      tween = null;
      view.position.copy(pose.position);
      view.target.copy(pose.target);
      view.shift = pose.shift;
      requestRender();
      return 0;
    }
    const distance = view.position.distanceTo(pose.position);
    const duration = 900 + Math.min(distance, 20) * 45;
    tween = {
      from: { position: view.position.clone(), target: view.target.clone(), shift: view.shift },
      to: pose,
      startedAt: null,
      duration,
      lift: Math.min(0.9, distance * 0.06),   // arc over the consoles instead of through them
    };
    requestRender();
    return duration;
  }

  function stepTween(now) {
    if (!tween) return;
    if (tween.startedAt === null) tween.startedAt = now;
    const linear = Math.min(1, (now - tween.startedAt) / tween.duration);
    const t = ease(linear);
    view.position.lerpVectors(tween.from.position, tween.to.position, t);
    view.position.y = Math.min(view.position.y + Math.sin(Math.PI * t) * tween.lift, ROOM.ceiling - 0.2);
    view.target.lerpVectors(tween.from.target, tween.to.target, t);
    view.shift = tween.from.shift + (tween.to.shift - tween.from.shift) * t;
    if (linear < 1) requestRender();
    else tween = null;
  }

  // ---------- selection ----------
  // A position opens in the Apollo set always, in the Personal set only where it holds a project.
  const openable = (id) => stations.has(id) && (screenSet === "apollo" || Boolean(panels.get(id)?.dataset.project));
  let current = null;
  let hovered = null;

  // The caption at the bottom left: the look-around hint, or what the pointed-at station holds.
  const hint = section.querySelector(".mocr-hint");
  // What the room hint says with nothing pointed at: what can be picked in this set.
  const idleHint = () => (screenSet === "apollo"
    ? "Drag to look around. Pick a console, a front screen or the DSKY for a closer look."
    : "Drag to look around. Pick a lit console or a front screen for a closer look.");
  const MINE_SCREEN_NAMES = { left: "Résumé", center: "About me", right: "The homelab" };
  function caption(id) {
    if (id.startsWith("screen:")) {
      const name = id.slice(7);
      const title = screenSet === "apollo"
        ? section.querySelector(`.screen-about[data-screen="${name}"] .crt-title`)?.textContent
        : MINE_SCREEN_NAMES[SCREEN_GROUP[name]];
      return `<strong>${title}</strong> ${tapOrClick} for a closer look.`;
    }
    if (id === "dsky") return screenSet === "apollo"
      ? "<strong>DSKY</strong> The spacecraft computer's keyboard. Not in the real room: added here to try it."
      : "<strong>DSKY</strong> The Apollo Guidance Computer's display and keyboard. Click to try it.";
    const tip = tags.get(id)?.querySelector(`.mocr-tag-tip [data-set="${screenSet}"]`);
    return tip ? tip.innerHTML : idleHint();
  }
  function paintHighlights() {
    if (typeof updateBack === "function") updateBack();
    stations.forEach((station, id) => {
      const colors = station.colors[screenSet];
      station.lamp.color.setHex(id === current || id === hovered ? colors.hot : colors.idle);
      station.halo.visible = (id === hovered || id === tourFocus) && !current;
      tags.get(id).classList.toggle("hot", id === hovered);
    });
    if (dskyHalo) dskyHalo.visible = (hovered === "dsky" || tourFocus === "dsky") && !dskyOpen;
    const hotGroup = hovered?.startsWith("screen:") ? SCREEN_GROUP[hovered.slice(7)] : null;
    screenHalos.forEach(({ name, ring }) => { ring.visible = Boolean(hotGroup) && SCREEN_GROUP[name] === hotGroup && !screenOpen; });
    if (hint) {
      hint.innerHTML = hovered && !current ? caption(hovered) : idleHint();
      hint.classList.toggle("pointing", Boolean(hovered && !current));
    }
    requestRender();
  }

  let swapTimers = [];
  function open(id, { instant = false, focus = true } = {}) {
    if (!openable(id)) return;
    rememberRoom();
    closePrivate();
    closeDsky({ returnFocus: false, fly: false });
    const previous = current;
    current = id;
    swapTimers.forEach(clearTimeout);
    tags.forEach((tag, key) => tag.setAttribute("aria-expanded", String(key === id)));
    stage.classList.add("docked");
    // The link names the project in the Personal set and the position in the Apollo set.
    history.replaceState(null, "", `#${screenSet === "apollo" ? id : panels.get(id).dataset.project}`);
    paintHighlights();
    const duration = flyTo(consolePose(id), instant);
    const arriving = panels.get(id);
    if (previous && previous !== id && duration) {
      // Going console to console: this one's screens stay on until the camera has left, the next one's come on
      // as it arrives.
      const leaving = panels.get(previous);
      arriving.hidden = false;
      arriving.classList.add("waiting");
      swapTimers = [
        setTimeout(() => { leaving.hidden = true; }, duration * 0.3),
        setTimeout(() => { arriving.classList.remove("waiting"); }, duration * 0.75),
      ];
      panels.forEach((panel, key) => { if (key !== id && key !== previous) panel.hidden = true; });
    } else {
      panels.forEach((panel, key) => { panel.hidden = key !== id; panel.classList.remove("waiting"); });
    }
    if (focus) arriving.focus({ preventScroll: true });
  }

  // ---------- the front screens in the Apollo set ----------
  function applyScreenView() {
    screenPanels.forEach((panel) => {
      panel.classList.toggle("bare", screenView === "screen");
      panel.querySelectorAll("[data-screen-view]").forEach((button) => {
        button.setAttribute("aria-pressed", String(button.dataset.screenView === screenView));
      });
    });
    requestRender();
  }
  // The same spot in each set: the Personal view for a front-wall group, and back.
  const GROUP_MODE = { left: "resume", center: "about", right: "homelab" };
  const MODE_GROUP = { resume: "left", about: "center", homelab: "right" };
  function openScreen(name, { instant = false, fly = true } = {}) {
    if (screenSet !== "apollo" || !screenPanels.has(name)) return;   // name: left, center or right
    rememberRoom();
    closeDsky({ returnFocus: false, fly: false });
    screenOpen = name;
    stage.classList.add("docked");
    screenPanels.forEach((panel, key) => { panel.hidden = key !== name; });
    applyScreenView();
    history.replaceState(null, "", `#screen-${name}`);
    paintHighlights();
    if (fly) flyTo(WALL_SPOTS[name](), instant);
    screenPanels.get(name).focus({ preventScroll: true });
  }
  function closeScreen({ fly = true } = {}) {
    if (!screenOpen) return;
    screenOpen = null;
    screenPanels.forEach((panel) => { panel.hidden = true; });
    stage.classList.remove("docked");
    history.replaceState(null, "", window.location.pathname + window.location.search);
    paintHighlights();
    if (!fly) return;
    // Opened from a Personal view by switching sets: back to the room is back to the room, as from that view.
    if (MODE_GROUP[mode]) setMode("title", { push: true });
    else flyTo(orbitPose());
  }
  section.querySelectorAll("[data-screen-view]").forEach((button) => button.addEventListener("click", () => {
    screenView = button.dataset.screenView;
    applyScreenView();
  }));

  // ---------- Back: the exact room view from before you focused on something ----------
  let roomSnapshot = null;   // { orbit, target, mode } from the moment of focusing; null if you came straight in
  const backButton = section.querySelector(".room-back");
  const focused = () => Boolean(current || screenOpen || dskyOpen || MODE_GROUP[mode]);
  function rememberRoom() {
    if (!inRoom() || current || screenOpen || dskyOpen) return;
    roomSnapshot = { orbit: { ...orbit }, target: orbitTarget.clone(), mode };
  }
  function updateBack() {
    if (backButton) backButton.hidden = !focused();
    resetButton.hidden = isHome() && !focused();
  }
  function backToRoom() {
    // Where focus goes afterwards: the button that opened this view.
    const opener = screenOpener || (current && tags.get(current)) || (dskyOpen && dskyTag) || null;
    screenOpener = null;
    const snap = roomSnapshot;
    roomSnapshot = null;
    closeDsky({ returnFocus: false, fly: false });
    closeScreen({ fly: false });
    if (current) close();
    if (MODE_GROUP[mode]) setMode(snap?.mode || "title", { push: true });
    if (snap) {
      Object.assign(orbit, snap.orbit);
      orbitTarget.copy(snap.target);
      flyTo(orbitPose());
    }
    updateBack();
    requestRender();
    // Escape or Back from a screen, the DSKY or a wall view: focus goes back to what opened it (or the room) rather
    // than to the page. The screen buttons show again once the room is drawn, so focus waits for its opener a moment.
    // Lost: on the page, in something now hidden, or still on a view's own container (tabindex -1).
    const lost = () => { const active = document.activeElement; return !active || active === document.body || Boolean(active.closest("[hidden]")) || active.matches('[tabindex="-1"]'); };
    if (opener) focusWhenShown(opener);
    else if (lost()) mount.focus({ preventScroll: true });
  }
  // Focus back onto a room button once the camera has stopped and the button is drawn again; the room holds it until
  // then. Safari focuses a visibility:hidden element where Chrome refuses, and a button focused mid-flight made the
  // follow-focus turn (below) aim from the wrong place.
  let focusWait = 0;
  function focusWhenShown(element) {
    const token = ++focusWait;
    mount.focus({ preventScroll: true });
    let frames = 0;
    const settle = () => {
      if (token !== focusWait || document.activeElement !== mount) return;   // superseded, or the visitor moved on
      if (!tween && element.checkVisibility({ visibilityProperty: true })) element.focus({ preventScroll: true });
      else if (++frames < 240) requestAnimationFrame(settle);
    };
    requestAnimationFrame(settle);
  }
  backButton?.addEventListener("click", () => backToRoom());

  function close() {
    if (!current) return;
    closePrivate();
    const previous = current;
    current = null;
    swapTimers.forEach(clearTimeout);
    panels.forEach((panel) => { panel.hidden = true; panel.classList.remove("waiting"); });
    tags.forEach((tag) => tag.setAttribute("aria-expanded", "false"));
    stage.classList.remove("docked");
    history.replaceState(null, "", window.location.pathname + window.location.search);
    paintHighlights();
    flyTo(orbitPose());
    focusWhenShown(tags.get(previous));
  }

  tags.forEach((tag, id) => {
    tag.setAttribute("aria-expanded", "false");
    tag.addEventListener("click", () => {
      if (mode !== "projects") setMode("projects", { push: true });
      open(id);
    });
    tag.addEventListener("pointerenter", () => { hovered = id; paintHighlights(); });
    tag.addEventListener("pointerleave", () => { hovered = null; paintHighlights(); });
    tag.addEventListener("focus", () => { hovered = id; paintHighlights(); });
    tag.addEventListener("blur", () => { hovered = null; paintHighlights(); });
  });
  // A front screen from the keyboard: what clicking it does. Focus lights it and shows its caption, like hovering.
  let screenOpener = null;   // the screen button a keyboard user opened a screen from; focus returns there
  function pickScreen(name, opener = null) {
    if (!inRoom() || current || dskyOpen || screenOpen) return;
    screenOpener = opener;
    if (screenSet === "apollo") openScreen(SCREEN_GROUP[name]);
    else setMode(SCREEN_VIEWS[name], { push: true });
  }
  screenTags.forEach((button) => {
    const id = `screen:${button.dataset.screen}`;
    button.addEventListener("click", () => pickScreen(button.dataset.screen, button));
    button.addEventListener("focus", () => { hovered = id; paintHighlights(); });
    button.addEventListener("blur", () => { if (hovered === id) { hovered = null; paintHighlights(); } });
  });
  section.querySelectorAll(".console-next").forEach((button) => button.addEventListener("click", () =>
    open(screenSet === "apollo" ? button.dataset.nextApollo : button.dataset.nextMine)));
  // The "i" beside a console's name: what that position did in the real room, and why this project sits there.
  section.querySelectorAll(".mocr-info").forEach((button) => {
    const about = section.querySelector(`#${button.getAttribute("aria-controls")}`);
    button.addEventListener("click", () => {
      const opening = about.hidden;
      about.hidden = !opening;
      button.setAttribute("aria-expanded", String(opening));
    });
  });
  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    if (tourStep >= 0) endTour();
    else if (roomCard && !roomCard.hidden) hideIntro();
    else if (drawer?.classList.contains("open")) closeDrawer();
    else if (focused()) backToRoom();
  });

  // ---------- "All projects": the list as a drawer at the left ----------
  function openDrawer() {
    drawer.classList.add("open");
    listToggle.setAttribute("aria-expanded", "true");
    drawerClose.focus({ preventScroll: true });
  }
  function closeDrawer({ returnFocus = true } = {}) {
    drawer.classList.remove("open");
    listToggle.setAttribute("aria-expanded", "false");
    if (returnFocus) listToggle.focus({ preventScroll: true });
  }
  if (drawer && listToggle) {
    listToggle.addEventListener("click", () => (drawer.classList.contains("open") ? closeDrawer() : openDrawer()));
    drawerClose.addEventListener("click", () => closeDrawer());
    // A project name in the list takes you to its console.
    drawer.querySelectorAll(".catalog-item").forEach((item) => {
      const link = item.querySelector("h3 a");
      link.addEventListener("click", (event) => {
        if (!stations.has(item.dataset.station)) return;
        event.preventDefault();
        closeDrawer({ returnFocus: false });
        open(item.dataset.station);
      });
    });
  }

  // ---------- looking around: drag, arrow keys, + and - ----------
  const isHome = () => {
    const home = homeOrbit();
    return Math.abs(orbit.azimuth - home.azimuth) < 1e-3 && Math.abs(orbit.elevation - home.elevation) < 1e-3
      && Math.abs(orbit.radius - home.radius) < 1e-3 && orbitTarget.distanceTo(ORBIT_TARGET) < 1e-3;
  };

  function moveOrbit(change) {
    if (current || !inRoom()) return;
    orbit.azimuth += change.azimuth || 0;
    orbit.elevation = Math.min(ORBIT_LIMITS.elevation[1], Math.max(ORBIT_LIMITS.elevation[0], orbit.elevation + (change.elevation || 0)));
    orbit.radius = Math.min(ORBIT_LIMITS.radius[1], Math.max(ORBIT_LIMITS.radius[0], orbit.radius + (change.radius || 0)));
    applyOrbit();
  }
  // The orbit point stays inside the room, a little clear of the walls, between desk height and the clock band.
  function clampTarget() {
    orbitTarget.x = Math.min(INSIDE.max.x - 1.2, Math.max(INSIDE.min.x + 1.2, orbitTarget.x));
    orbitTarget.z = Math.min(INSIDE.max.z - 1.2, Math.max(INSIDE.min.z + 1.2, orbitTarget.z));
    orbitTarget.y = Math.min(ROOM.ceiling - 0.8, Math.max(0.6, orbitTarget.y));
  }
  const flatForward = new THREE.Vector3();
  const flatRight = new THREE.Vector3();
  const UP = new THREE.Vector3(0, 1, 0);
  // Pan: move the orbit point with the picture, sideways along the floor and up or down, so dragging up shows more of
  // what's above (the top of a screen, the clocks). Forward and back is the zoom. dx, dy in screen pixels.
  function panBy(dx, dy) {
    if (current || !inRoom()) return;
    camera.getWorldDirection(flatForward);
    flatForward.y = 0;
    if (flatForward.lengthSq() < 1e-6) return;
    flatForward.normalize();
    flatRight.crossVectors(flatForward, UP);
    const scale = Math.max(orbit.radius, 2) * 0.0016;
    orbitTarget.addScaledVector(flatRight, -dx * scale).addScaledVector(UP, dy * scale);
    clampTarget();
    applyOrbit();
  }
  // What lies under a screen point, for zooming toward it: the nearest visible surface, or null.
  function surfaceUnder(clientX, clientY) {
    const bounds = canvas.getBoundingClientRect();
    pointer.set(((clientX - bounds.left) / bounds.width) * 2 - 1, -((clientY - bounds.top) / bounds.height) * 2 + 1);
    raycaster.setFromCamera(pointer, camera);
    const hit = raycaster.intersectObjects(scene.children, true)
      .find((h) => h.object.visible && h.object.material?.visible !== false && !h.object.userData.halo && h.object.parent?.visible !== false);
    return hit ? hit.point : null;
  }
  // Zoom toward the cursor: the camera closes in on what's under it, and once it's as close as the orbit allows,
  // it keeps going forward by moving the orbit point. amount < 0 zooms in.
  const zoomGoal = new THREE.Vector3();
  function zoomAt(clientX, clientY, amount) {
    if (current || !inRoom()) return;
    const point = surfaceUnder(clientX, clientY);
    const before = orbit.radius;
    const after = Math.min(ORBIT_LIMITS.radius[1], Math.max(ORBIT_LIMITS.radius[0], before * Math.exp(amount)));
    if (point && amount < 0) {
      zoomGoal.copy(point);   // toward the point itself, height included, so zooming at a screen's top goes there
      const share = after < before ? 1 - after / before : Math.min(0.12, -amount * 0.8);   // at the closest, step forward
      orbitTarget.lerp(zoomGoal, share);
      clampTarget();
    }
    orbit.radius = after;
    applyOrbit();
  }
  function applyOrbit() {
    tween = null;
    const pose = orbitPose();
    view.position.copy(pose.position);
    view.target.copy(pose.target);
    view.shift = 0;
    resetButton.hidden = isHome() && !focused();
    requestRender();
  }

  resetButton.addEventListener("click", () => {
    // While focused on something, Reset view goes straight back to the room's home view.
    if (focused()) {
      roomSnapshot = { orbit: { ...homeOrbit() }, target: ORBIT_TARGET.clone(), mode: MODE_GROUP[mode] ? "title" : mode };
      backToRoom();
      return;
    }
    Object.assign(orbit, homeOrbit());
    orbitTarget.copy(ORBIT_TARGET);
    resetButton.hidden = true;
    flyTo(orbitPose());
    mount.focus({ preventScroll: true });
  });

  // The style sheet stops pinches from zooming the page, but a browser can still zoom it (an accessibility "force zoom"
  // setting, say). Zoomed, the page's corners are off screen and every drag turns the room, so Reset view, the screen
  // set toggle and Back follow the part of the page in view (style.css .page-zoomed), at their usual size.
  function followVisualViewport() {   // a declaration, not a const: the room's on/off switch calls it before this line runs
    const visible = window.visualViewport;
    if (!visible) return;
    const zoomed = visible.scale > 1.01 && document.documentElement.classList.contains("mocr-ready");
    section.classList.toggle("page-zoomed", zoomed);
    if (!zoomed) return;
    const vars = {
      "--vv-left": visible.offsetLeft, "--vv-top": visible.offsetTop,
      "--vv-right": stage.clientWidth - visible.offsetLeft - visible.width,
      "--vv-bottom": stage.clientHeight - visible.offsetTop - visible.height,
    };
    for (const [name, value] of Object.entries(vars)) section.style.setProperty(name, `${value}px`);
    section.style.setProperty("--vv-shrink", String(1 / visible.scale));
    // Scale each control about the page corner it's inset from; the insets change with the screen size.
    for (const [selector, corner] of [[".mocr-reset", "end"], [".room-controls", "end"], [".room-back", "start"]]) {
      const control = section.querySelector(selector);
      if (!control) continue;
      const inset = getComputedStyle(control);
      control.style.transformOrigin = corner === "end"
        ? `calc(100% + ${inset.right}) calc(100% + ${inset.bottom})`
        : `calc(-1 * ${inset.left}) calc(-1 * ${inset.top})`;
    }
  }
  if (window.visualViewport) {
    window.visualViewport.addEventListener("resize", followVisualViewport);
    window.visualViewport.addEventListener("scroll", followVisualViewport);
  }

  mount.addEventListener("keydown", (event) => {
    const step = event.shiftKey ? 2.5 : 1;
    const moves = {
      ArrowLeft: { azimuth: -0.1 * step },
      ArrowRight: { azimuth: 0.1 * step },
      ArrowUp: { elevation: 0.06 * step },
      ArrowDown: { elevation: -0.06 * step },
      "+": { radius: -0.6 * step },
      "=": { radius: -0.6 * step },
      "-": { radius: 0.6 * step },
    };
    if (current) return;
    if (moves[event.key]) {
      event.preventDefault();
      moveOrbit(moves[event.key]);
    } else if (event.key === "Home") {
      event.preventDefault();
      resetButton.click();
    }
  });

  // Tabbing onto a console, a screen, wall text or a clock turns the camera to centre it, so focus is never off screen
  // or at the edge. Keyboard focus only (a click lands on something already in view).
  const awayFrom = new THREE.Vector3();
  const centred = new THREE.Vector3();
  const wrapAngle = (angle) => Math.atan2(Math.sin(angle), Math.cos(angle));
  function faceToward(point) {
    // Look along a line through the point: from where the camera stands for something out in the room, square to the
    // wall for something on it. The orbit point goes on that line, the nearest spot to the point it's allowed to be,
    // so the camera, the orbit point and the point line up and the point lands mid-picture.
    orbitTarget.copy(point);
    clampTarget();
    const nearest = orbitTarget.clone();
    awayFrom.subVectors(nearest, point);
    if (awayFrom.x ** 2 + awayFrom.z ** 2 < 1e-4) awayFrom.subVectors(camera.position, point);
    const azimuth = orbit.azimuth + wrapAngle(Math.atan2(awayFrom.x, awayFrom.z) - orbit.azimuth);
    // High up (the clocks), a lower camera may still fit the line; else the nearest spot, turned toward the point.
    let found = false;
    for (const elevation of [orbit.elevation, ORBIT_LIMITS.elevation[0]]) {
      const direction = new THREE.Vector3(
        Math.cos(elevation) * Math.sin(azimuth), Math.sin(elevation), Math.cos(elevation) * Math.cos(azimuth));
      for (let along = 0; along < 12 && !found; along += 0.1) {
        centred.copy(point).addScaledVector(direction, along);
        orbitTarget.copy(centred);
        clampTarget();
        found = orbitTarget.distanceTo(centred) < 1e-3;
      }
      if (found) { orbit.elevation = elevation; break; }
    }
    if (!found) orbitTarget.copy(nearest);
    orbit.azimuth = azimuth;
    flyTo(orbitPose());
    resetButton.hidden = isHome() && !focused();
  }
  // A link on a wall screen: its own spot on the screen, from where it sits in the screen's (untransformed) layout, so
  // a link at the edge of a wide screen is the thing centred, not the screen's middle.
  function spotOnScreen(element, host, [topLeft, topRight, bottomRight, bottomLeft]) {
    let x = element.offsetWidth / 2;
    let y = element.offsetHeight / 2;
    for (let node = element; node && node !== host; node = node.offsetParent) {
      x += node.offsetLeft - (node.offsetParent?.scrollLeft || 0);
      y += node.offsetTop - (node.offsetParent?.scrollTop || 0);
    }
    const u = Math.min(1, Math.max(0, x / host.offsetWidth));
    const v = Math.min(1, Math.max(0, y / host.offsetHeight));
    const top = topLeft.clone().lerp(topRight, u);
    return top.lerp(bottomLeft.clone().lerp(bottomRight, u), v);
  }
  // The stage never scrolls (overflow: hidden), but focusing something off screen makes the browser scroll it anyway to
  // show it, which slides the whole room sideways and leaves blank page in view. WebKit does that after focusin has
  // run, so put it back whenever it happens rather than once beforehand.
  stage.addEventListener("scroll", () => { if (stage.scrollLeft || stage.scrollTop) stage.scrollTo(0, 0); });
  section.addEventListener("focusin", (event) => {
    const element = event.target;
    if (!inRoom() || current || !element.matches(":focus-visible") || !element.checkVisibility({ visibilityProperty: true })) return;
    const host = element.closest(".wall-screen, .wall-clock, .screen-tag, .mocr-tag[data-station]");
    if (!host) return;
    const corners = host.matches(".wall-clock") ? clockCorners.get(host.dataset.clock)
      : host.matches(".mocr-tag[data-station]") ? stations.get(host.dataset.station)?.parts.plate
      : host.matches(".screen-tag") ? Object.keys(SCREEN_GROUP).filter((name) => SCREEN_GROUP[name] === host.dataset.screenGroup).flatMap((name) => screenCorners.get(name) || [])
        : screenCorners.get(host.dataset.screen);
    if (!corners?.length) return;
    // Already about mid-picture (within a twentieth of the window): leave the camera be.
    const box = element.getBoundingClientRect();
    const bounds = stage.getBoundingClientRect();
    const middleX = bounds.left + bounds.width / 2;
    const middleY = bounds.top + size.top + (bounds.height - size.top) / 2;
    const near = Math.abs(box.left + box.width / 2 - middleX) < bounds.width * 0.05
      && Math.abs(box.top + box.height / 2 - middleY) < bounds.height * 0.05;
    if (!near) faceToward(host.matches(".wall-screen") ? spotOnScreen(element, host, corners)
      : corners.reduce((sum, point) => sum.add(point), new THREE.Vector3()).divideScalar(corners.length));
  });

  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const canvas = renderer.domElement;
  // A station id, "dsky" for the DSKY on the FLIGHT desk (which wins over FLIGHT's own target), or null.
  function stationUnder(event) {
    const bounds = canvas.getBoundingClientRect();
    pointer.set(((event.clientX - bounds.left) / bounds.width) * 2 - 1, -((event.clientY - bounds.top) / bounds.height) * 2 + 1);
    raycaster.setFromCamera(pointer, camera);
    // Only what you can see counts: a console or screen behind something solid (your own desk, when seated, or a
    // console between you and a screen) can't be picked through it.
    const solid = raycaster.intersectObjects(scene.children, true)
      .find((h) => h.object.visible && h.object.material?.visible !== false && !h.object.userData.halo && !h.object.userData.chair
        && h.object.parent?.visible !== false);
    const reach = solid ? solid.distance + 0.05 : Infinity;
    const hits = raycaster.intersectObjects([...pickable, ...screenMeshes.filter((mesh) => mesh.parent.visible)], false)
      .filter((hit) => hit.distance <= reach);
    if (hits.some((hit) => hit.object.userData.dsky)) return "dsky";
    if (!hits[0]) return null;
    return hits[0].object.userData.station || `screen:${hits[0].object.userData.screen}`;
  }

  // Two fingers pinch the camera in and out, as the wheel does; a pinch is never a click or a drag. Anywhere on the
  // page, not just the canvas: the style sheet stops the browser zooming the page, so a pinch on a screen or the masthead
  // zooms the room instead of doing nothing. Capture phase, so the count is up before the canvas's own handlers run.
  const touches = new Map();
  let pinchSpread = 0;
  const spread = () => { const [a, b] = [...touches.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
  const pinchable = () => document.documentElement.classList.contains("mocr-ready") && !screenOpen && !dskyOpen;
  document.addEventListener("pointerdown", (event) => {
    if (event.pointerType !== "touch" || !pinchable()) return;
    touches.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (touches.size === 2) { pinchSpread = spread(); press = null; canvas.classList.remove("dragging"); }
  }, true);
  let pinchMiddle = null;
  const middle = () => { const [a, b] = [...touches.values()]; return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; };
  document.addEventListener("pointermove", (event) => {
    if (!touches.has(event.pointerId)) return;
    touches.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (touches.size !== 2) return;
    const now = spread();
    const mid = middle();
    if (!inRoom()) unlock();
    if (pinchMiddle) panBy(mid.x - pinchMiddle.x, mid.y - pinchMiddle.y);   // two fingers moving together pan
    if (pinchSpread > 0 && now > 0) zoomAt(mid.x, mid.y, Math.log(pinchSpread / now));   // apart or together zoom
    pinchSpread = now;
    pinchMiddle = mid;
  }, true);
  const lift = (event) => { touches.delete(event.pointerId); if (touches.size < 2) pinchMiddle = null; };
  document.addEventListener("pointerup", lift, true);
  document.addEventListener("pointercancel", lift, true);

  let press = null;   // set while a pointer is down; a press that moves more than a few pixels is a drag, not a click
  canvas.addEventListener("pointerdown", (event) => {
    if ((event.button !== 0 && event.button !== 2) || touches.size > 1) return;
    // Right-drag, or Shift + drag, pans; a plain left-drag orbits.
    press = { x: event.clientX, y: event.clientY, lastX: event.clientX, lastY: event.clientY, dragging: false,
      pan: event.button === 2 || event.shiftKey, right: event.button === 2 };
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener("pointermove", (event) => {
    if (touches.size > 1) return;   // pinching
    if (press) {
      if (!press.dragging && !current && !dskyOpen && !screenOpen && Math.hypot(event.clientX - press.x, event.clientY - press.y) > 5) {
        press.dragging = true;
        canvas.classList.add("dragging");
        if (!inRoom()) unlock();
      }
      if (press.dragging) {
        if (press.pan) panBy(event.clientX - press.lastX, event.clientY - press.lastY);
        else moveOrbit({ azimuth: -(event.clientX - press.lastX) * 0.006, elevation: (event.clientY - press.lastY) * 0.004 });
        press.lastX = event.clientX;
        press.lastY = event.clientY;
        return;
      }
    }
    const under = stationUnder(event);
    const live = inRoom() && !current && !dskyOpen && !screenOpen;
    const id = live && under && (under.startsWith("screen:") || under === "dsky" || openable(under)) ? under : null;
    canvas.classList.toggle("pointing", Boolean(id));
    if (id !== hovered) { hovered = id; paintHighlights(); }
  });
  function release(event) {
    if (!press) return;
    const wasDrag = press.dragging || press.right;   // a right-click never opens anything
    press = null;
    canvas.classList.remove("dragging");
    if (event.type === "pointerup" && !wasDrag) {
      const id = stationUnder(event);
      if (dskyOpen || screenOpen) return;
      if (id === "dsky") {
        if (inRoom() && !current) openDsky();
      } else if (id?.startsWith("screen:")) {
        // The Apollo set has the screens' own views; the Personal set goes to the page each screen carries.
        if (inRoom() && !current && screenSet === "apollo") openScreen(SCREEN_GROUP[id.slice(7)]);
        else if (inRoom() && !current) setMode(SCREEN_VIEWS[id.slice(7)], { push: true });
      } else if (id && id !== current && openable(id)) {
        if (mode !== "projects") setMode("projects", { push: true });
        open(id);
      }
    }
  }
  // What each front screen carries in the Personal set.
  const SCREEN_VIEWS = { main: "about", side: "homelab", wingA: "homelab", wingL1: "resume", wingL2: "resume" };
  canvas.addEventListener("pointerup", release);
  canvas.addEventListener("pointercancel", release);
  canvas.addEventListener("contextmenu", (event) => event.preventDefault());   // right-drag pans
  // The wheel, and a trackpad's pinch (which arrives as a wheel with ctrlKey), zoom toward the cursor.
  canvas.addEventListener("wheel", (event) => {
    if (current || screenOpen || dskyOpen) return;
    event.preventDefault();
    if (!inRoom()) unlock();
    const lines = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? 400 : 1;
    const amount = event.deltaY * lines * (event.ctrlKey ? 0.01 : 0.0015);
    zoomAt(event.clientX, event.clientY, Math.max(-0.5, Math.min(0.5, amount)));
  }, { passive: false });
  canvas.addEventListener("pointerleave", () => { if (!press && hovered) { hovered = null; paintHighlights(); } });

  // ---------- views: the title shot, About, and the consoles ----------
  const mastheadLinks = [...document.querySelectorAll(".masthead a")];
  const PATHS = { title: "/", about: "/#about", homelab: "/#homelab", resume: "/#resume", projects: "/projects/" };
  const siteTitle = document.title.replace(/^Projects · /, "");
  const TITLES = { title: siteTitle, about: `About · ${siteTitle}`, homelab: `Homelab · ${siteTitle}`, resume: `Résumé · ${siteTitle}`, projects: `Projects · ${siteTitle}` };
  function modeFromLocation() {
    if (window.location.pathname.startsWith("/projects")) return "projects";
    return { "#about": "about", "#homelab": "homelab", "#resume": "resume" }[window.location.hash] || "title";
  }
  // Masthead and wall links that the room answers in place. The full /homelab/ page stays a page; only the
  // masthead's Homelab link flies to the wall screens (which link on to the full tour).
  function modeForLink(link) {
    const url = new URL(link.href, window.location.href);
    if (url.origin !== window.location.origin) return null;
    if (url.pathname === "/projects/") return "projects";
    if (url.pathname === "/homelab/" && link.closest(".masthead")) return "homelab";
    if (url.pathname === "/resume/" && link.closest(".masthead")) return "resume";
    if (url.pathname === "/") return { "#about": "about", "#homelab": "homelab", "#resume": "resume" }[url.hash] || "title";
    return null;
  }
  function showViews() {
    wallScreens.forEach((screen) => {
      const views = [...screen.querySelectorAll(":scope > .wall-view")];
      const chosen = views.find((view) => view.dataset.view === mode) || views.find((view) => "default" in view.dataset) || views[0];
      views.forEach((view) => { view.hidden = view !== chosen; });
    });
  }
  // The title card: on a first visit, and from "Take the tour", it says where you are and offers the tour.
  const INTRO_KEY = "meklab-room-intro";
  const roomCard = section.querySelector(".room-card");
  let introTimer = null;
  // The card waits for a choice: start the tour, or skip it (a click into the room skips it too).
  function showIntro() {
    if (!roomCard) return;
    endTour();
    roomCard.hidden = false;
    clearTimeout(introTimer);
    try { localStorage.setItem(INTRO_KEY, "seen"); } catch { /* storage blocked */ }
  }
  function hideIntro() {
    clearTimeout(introTimer);
    if (roomCard) roomCard.hidden = true;
  }
  roomCard?.querySelector(".room-card-close")?.addEventListener("click", hideIntro);
  canvas.addEventListener("pointerdown", hideIntro);
  section.querySelector(".room-intro")?.addEventListener("click", () => showIntro());
  roomCard?.querySelector(".room-card-tour")?.addEventListener("click", () => startTour());

  // "Private source" on a console opens why, in a panel above the bottom bar (the key strip itself is clipped to
  // what the camera sees, so a popover there would be cut off).
  const privatePop = section.querySelector(".private-pop");
  const privateKeys = [...section.querySelectorAll(".console-key-private")];
  function closePrivate() {
    privateKeys.forEach((key) => { key.open = false; });
    if (privatePop) privatePop.hidden = true;
  }
  privateKeys.forEach((key) => key.addEventListener("toggle", () => {
    if (!privatePop) return;
    if (key.open) {
      privateKeys.forEach((other) => { if (other !== key) other.open = false; });
      privatePop.textContent = key.querySelector(".private-why").textContent;
      privatePop.hidden = false;
    } else if (!privateKeys.some((other) => other.open)) privatePop.hidden = true;
  }));

  // ---------- the tour: a bubble pointing at one thing at a time, from the room view ----------
  const tour = section.querySelector(".tour");
  const tourRing = tour?.querySelector(".tour-ring");
  const tourBubble = tour?.querySelector(".tour-bubble");
  const touch = window.matchMedia("(pointer: coarse)").matches;
  const tapOrClick = touch ? "Tap" : "Click";
  let tourStep = -1;   // -1: no tour
  let tourFocus = null;   // the station (or "dsky") whose halo the current step lights
  const tourBox = { left: 0, top: 0, right: 0, bottom: 0 };
  // The on-screen box around some points in the room, or null when any is behind the camera.
  function projectedBox(points) {
    let left = Infinity; let right = -Infinity; let top = Infinity; let bottom = -Infinity;
    for (const point of points) {
      corner.copy(point).project(camera);
      if (corner.z > 1) return null;
      const x = (corner.x * 0.5 + 0.5) * size.width;
      const y = (-corner.y * 0.5 + 0.5) * size.height;
      left = Math.min(left, x); right = Math.max(right, x); top = Math.min(top, y); bottom = Math.max(bottom, y);
    }
    return Object.assign(tourBox, { left, top, right, bottom });
  }
  function elementBox(element) {
    const outer = stage.getBoundingClientRect();
    const inner = element.getBoundingClientRect();
    return Object.assign(tourBox, { left: inner.left - outer.left, top: inner.top - outer.top, right: inner.right - outer.left, bottom: inner.bottom - outer.top });
  }
  // The console the first step points at: OpenClef from the usual corner shot; on a tall window, whose opening shot
  // looks straight down the room, Long Odds near the middle.
  const tourConsole = () => (stage.clientWidth < stage.clientHeight ? "pao" : "op");
  const TOUR = [
    { title: "The consoles", focus: tourConsole,
      text: () => (screenSet === "apollo"
        ? `Every console is a real flight controller's position, with who sat there during Apollo 13's broadcast and what was on its screens. ${tapOrClick} one to take its seat.`
        : `Each lit console holds one of my projects. ${tapOrClick} one to take its seat: its screens show the project, and the card between them tells you about it.`),
      target: () => projectedBox(Object.values(stations.get(tourConsole()).parts).flat()) },
    { title: "The big screens",
      text: () => (screenSet === "apollo"
        ? `The front wall as it was that evening: the plotting display in the center, mission pages on the left wing, the broadcast on the right. ${tapOrClick} one to read about it.`
        : `About me is on the center screen, the résumé on the left wing and the homelab on the right. ${tapOrClick} one to zoom in.`),
      target: () => projectedBox(screenCorners.get("main")) },
    { title: "The clocks", text: () => `${touch ? "Tap" : "Point at"} a clock to see what it counts.`,
      target: () => projectedBox([...clockCorners.values()].flat()) },
    { title: "Personal or Apollo",
      text: () => (screenSet === "apollo"
        ? "Switch back to Personal for my projects on the same consoles and screens."
        : "Switch to Apollo to see the room as it was on 13 April 1970, during Apollo 13's fourth TV broadcast: every station, screen and clock as close to the record as I could get it."),
      target: () => elementBox(section.querySelector(".screen-toggle")) },
    { title: "The DSKY", focus: "dsky",
      text: () => `The Apollo Guidance Computer's display and keyboard, on the GUIDO desk. ${tapOrClick} it to try it: crews keyed a verb and a noun, then ENTR.`,
      target: () => (dskyCorners.length ? projectedBox(dskyCorners) : null) },
    { title: "Getting around",
      text: () => (touch
        ? "Drag to look around, drag with two fingers to move across the room, and pinch to zoom in on whatever's between them. Reset view, here, brings you back; All projects, at the top, lists everything plainly."
        : "Drag to look around, right-drag (or Shift + drag) to move across the room, and scroll or pinch to zoom in on whatever's under the pointer. Reset view, here, brings you back; All projects, at the top, lists everything plainly."),
      reset: true, target: () => elementBox(resetButton) },
  ];
  const dots = tour?.querySelector(".tour-dots");
  function showStep() {
    const step = TOUR[tourStep];
    tourFocus = (typeof step.focus === "function" ? step.focus() : step.focus) || null;
    // Reset view hides at the home view; the step about it shows it so there's something to point at.
    resetButton.hidden = step.reset ? false : isHome() && !focused();
    tour.querySelector(".tour-count").textContent = `${tourStep + 1} of ${TOUR.length}`;
    tour.querySelector(".tour-title").textContent = step.title;
    tour.querySelector(".tour-text").textContent = step.text();
    tour.querySelector(".tour-back").hidden = tourStep === 0;
    tour.querySelector(".tour-next").textContent = tourStep === TOUR.length - 1 ? "Done" : "Next";
    if (dots) dots.innerHTML = TOUR.map((_, index) => `<i${index === tourStep ? ' class="on"' : ""}></i>`).join("");
    paintHighlights();
    requestRender();
  }
  function startTour() {
    if (!tour) return;
    hideIntro();
    if (!inRoom() || current || screenOpen || dskyOpen) return;
    tourStep = 0;
    tour.hidden = false;
    showStep();
    tourBubble.focus({ preventScroll: true });
  }
  function endTour() {
    if (!tour || tourStep < 0) return;
    tourStep = -1;
    tourFocus = null;
    tour.hidden = true;
    resetButton.hidden = isHome() && !focused();
    paintHighlights();
    requestRender();
  }
  tour?.querySelector(".tour-skip").addEventListener("click", () => endTour());
  tour?.querySelector(".tour-back").addEventListener("click", () => { if (tourStep > 0) { tourStep -= 1; showStep(); } });
  tour?.querySelector(".tour-next").addEventListener("click", () => {
    if (tourStep >= TOUR.length - 1) endTour();
    else { tourStep += 1; showStep(); }
  });
  tourBubble?.addEventListener("keydown", (event) => {
    if (event.key === "ArrowRight") tour.querySelector(".tour-next").click();
    if (event.key === "ArrowLeft" && tourStep > 0) tour.querySelector(".tour-back").click();
  });
  // Each frame: the ring around the step's target and the bubble beside it (a sheet at the bottom on narrow screens).
  const narrow = window.matchMedia("(max-width: 46rem)");
  function placeTour() {
    if (tourStep < 0) return;
    if (current || screenOpen || dskyOpen || !inRoom()) { endTour(); return; }   // they went exploring
    const target = TOUR[tourStep].target();
    const pad = 8;
    tourRing.hidden = !target || Boolean(TOUR[tourStep].focus);   // a halo already marks a console or the DSKY
    tour.classList.toggle("free", !target);
    if (target) {
      tourRing.style.transform = `translate(${(target.left - pad).toFixed(1)}px, ${(target.top - pad).toFixed(1)}px)`;
      tourRing.style.width = `${(target.right - target.left + pad * 2).toFixed(1)}px`;
      tourRing.style.height = `${(target.bottom - target.top + pad * 2).toFixed(1)}px`;
    }
    if (narrow.matches || !target) { tourBubble.style.transform = ""; tourBubble.dataset.side = ""; return; }
    const bubbleWidth = tourBubble.offsetWidth;
    const bubbleHeight = tourBubble.offsetHeight;
    const gap = 18;
    const below = target.bottom + pad + gap + bubbleHeight < size.height - 60;
    const top = below ? target.bottom + pad + gap : Math.max(size.top + 8, target.top - pad - gap - bubbleHeight);
    const center = (target.left + target.right) / 2;
    const left = Math.min(Math.max(12, center - bubbleWidth / 2), size.width - bubbleWidth - 12);
    tourBubble.style.transform = `translate(${left.toFixed(1)}px, ${top.toFixed(1)}px)`;
    tourBubble.dataset.side = below ? "below" : "above";
    tourBubble.style.setProperty("--arrow-x", `${Math.min(Math.max(18, center - left), bubbleWidth - 18).toFixed(1)}px`);
  }
  // The screen set: "mine" lays the HTML screens over the glass; "apollo" puts the Apollo 11 set on the glass. The
  // screens the camera is pushed into (About, Homelab) always show mine.
  const FOCUSED = { about: ["main"], homelab: ["wingA"], resume: ["wingL1", "wingL2"] };
  // Each feed plays only while its set is up and the room is on screen.
  function setFeeds() {
    const live = roomActive && !document.hidden;
    setBroadcast(screenSet === "apollo" && live);
    prints.set(screenSet === "mine" && live);
  }
  function applyScreens() {
    // The Personal views (About, Homelab, Résumé) show the Personal screens; in the Apollo set the same spots show Apollo's.
    const focused = screenSet === "mine" ? FOCUSED[mode] || [] : [];
    stage.dataset.screens = screenSet;
    section.dataset.screens = screenSet;   // the console panels sit outside the stage
    screenMaterials.forEach((material, name) => {
      const mine = screenSet === "mine" || focused.includes(name);
      material.map = mine ? mineTextures[name] : apolloTextures[name];
      // In the room view the side screen plays the prints feed; the portrait is laid over it only for About.
      const html = mine && (name !== "side" || focused.includes("side"));
      const variants = screenVariants.get(name);
      if (variants) {
        variants.apollo.parts.visible = !mine;
        variants.mine.parts.visible = mine;
        screenCorners.set(name, (mine ? variants.mine : variants.apollo).corners);
      }
      wallScreens.get(name)?.classList.toggle("off", !html);
    });
    setButtons.forEach((button) => button.setAttribute("aria-pressed", String(button.dataset.set === screenSet)));
    plates.forEach((plate) => { plate.material.map = plate[screenSet]; });
    setFeeds();
    dimForBroadcast();
    crts.forEach((crt) => {
      crt.material.map = screenSet === "apollo" ? crt.apollo : crt.material.userData.mineMap || crt.generatedMap;
      crt.material.needsUpdate = true;
    });
    drawClocks();
    requestRender();
  }
  setButtons.forEach((button) => button.addEventListener("click", () => {
    const atScreens = screenOpen;
    screenSet = button.dataset.set;
    try { localStorage.setItem(SET_KEY, screenSet); } catch { /* storage blocked: this visit only */ }
    // At a front-wall spot the camera stays put; only what the screens show changes.
    if (atScreens && screenSet !== "apollo") {
      if (MODE_GROUP[mode]) { closeScreen({ fly: false }); history.replaceState(null, "", PATHS[mode]); }
      else setMode(GROUP_MODE[atScreens], { push: true });   // the same spot, so the camera doesn't move
    }
    applyScreens();
    if (screenSet === "apollo" && MODE_GROUP[mode] && !screenOpen) openScreen(MODE_GROUP[mode], { fly: false });
    // Seated at a position that doesn't open in this set: back to the room. Otherwise the link follows the set.
    if (current && !openable(current)) close();
    else if (current) history.replaceState(null, "", `#${screenSet === "apollo" ? current : panels.get(current).dataset.project}`);
    paintHighlights();
  }));
  function openDsky() {
    if (!dskyPanel || !dskyUnit) return;
    rememberRoom();
    dskyOpen = true;
    hovered = null;
    paintHighlights();
    const unitDisplay = dskyPanel.querySelector(".dsky");
    if (unitDisplay) dskyFace.append(unitDisplay);
    dskyFace.hidden = false;
    dskyPanel.hidden = false;
    dskyTag.setAttribute("aria-expanded", "true");
    stage.classList.add("dsky-open", "docked");
    flyTo(dskyPose());
    dskyFace.querySelector(".dsky")?.dispatchEvent(new CustomEvent("dsky:open"));
    dskyPanel.focus({ preventScroll: true });
  }
  function closeDsky({ returnFocus = true, fly = true } = {}) {
    if (!dskyOpen) return;
    dskyOpen = false;
    dskyFace.hidden = true;
    dskyPanel.hidden = true;
    dskyTag.setAttribute("aria-expanded", "false");
    stage.classList.remove("dsky-open");
    if (!current) stage.classList.remove("docked");
    if (fly) flyTo(poseForMode(mode));
    if (returnFocus) mount.focus({ preventScroll: true });
    requestRender();
  }
  dskyTag?.addEventListener("click", () => (dskyOpen ? closeDsky() : openDsky()));
  dskyTag?.addEventListener("focus", () => { hovered = "dsky"; paintHighlights(); });
  dskyTag?.addEventListener("blur", () => { if (hovered === "dsky") { hovered = null; paintHighlights(); } });
  // Letting go of the camera from a wall view: the room view, without changing the address.
  function unlock() {
    setMode("projects");
  }
  function setMode(next, { instant = false, push = false } = {}) {
    if (MODE_GROUP[next] && !MODE_GROUP[mode]) rememberRoom();   // into About, Homelab or the résumé from the room
    if (next !== "projects" && current) {
      current = null;
      panels.forEach((panel) => { panel.hidden = true; });
      tags.forEach((tag) => tag.setAttribute("aria-expanded", "false"));
      stage.classList.remove("docked");
      paintHighlights();
    }
    if (next !== "projects" && drawer?.classList.contains("open")) closeDrawer({ returnFocus: false });
    closeDsky({ returnFocus: false });
    closeScreen({ fly: false });
    mode = next;
    stage.dataset.mode = next;
    showViews();
    if (listToggle) listToggle.hidden = next !== "projects" && next !== "title";
    mastheadLinks.forEach((link) => {
      if (modeForLink(link) === next && link.closest("nav")) link.setAttribute("aria-current", "page");
      else if (link.closest("nav") && modeForLink(link)) link.removeAttribute("aria-current");
    });
    document.title = TITLES[next];
    if (push) history.pushState({ mode: next }, "", PATHS[next]);
    applyScreens();
    flyTo(poseForMode(next), instant);
    if (!instant) section.querySelector({ about: ".wall-about", homelab: ".wall-homelab", resume: ".wall-resume-full" }[next] || "none")?.focus({ preventScroll: true });
    updateBack();
  }
  document.querySelectorAll(".masthead a").forEach((link) => link.addEventListener("click", (event) => {
    const next = modeForLink(link);
    if (!next || !roomActive || event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return;
    event.preventDefault();
    if (next === mode && next === "projects" && current) { close(); return; }
    if (next !== mode) setMode(next, { push: true });
  }));
  window.addEventListener("popstate", () => {
    if (!roomActive) return;
    const next = modeFromLocation();
    setMode(next);
    const slug = decodeURIComponent(window.location.hash.slice(1));
    const station = [...panels.values()].find((panel) => panel.dataset.project === slug)?.dataset.station
      || (panels.has(slug) ? slug : null);
    if (next === "projects" && station) open(station, { focus: false });
    else if (next === "projects" && slug.startsWith("screen-") && screenPanels.has(SCREEN_GROUP[slug.slice(7)] || slug.slice(7))) {
      if (screenSet !== "apollo") { screenSet = "apollo"; applyScreens(); }
      openScreen(SCREEN_GROUP[slug.slice(7)] || slug.slice(7));
    }
  });
  document.addEventListener("visibilitychange", () => setFeeds());
  setInterval(() => {
    if (!roomActive || document.hidden) return;
    drawClocks();
    requestRender();
  }, 1000);

  // ---------- the entrance: screens lit in a dark room, then the ceiling lights come on, front rows first ----------
  const LIGHTS = [[ambient, ambient.intensity], [keyLight, keyLight.intensity], [fillLight, fillLight.intensity]];
  // The flight controllers worked with the room lights down so the screens read; the Apollo set does the same.
  let lightShare = 1;
  function setLights(share) {
    lightShare = share;
    const dim = screenSet === "apollo" ? 0.62 : 1;
    LIGHTS.forEach(([light, full]) => { light.intensity = full * (0.08 + 0.92 * share) * dim; });
  }
  function dimForBroadcast() { setLights(lightShare); }
  function lightsOn() {
    if (reduceMotion) return;
    const order = [...fixtures].sort((a, b) => a.z - b.z || a.column - b.column);
    // ?lights=slow: about six seconds, a row at a time with a pause between rows, for comparing.
    const slow = new URLSearchParams(window.location.search).get("lights") === "slow";
    const STEP = (slow ? 4200 : 1500) / order.length;
    const ROW_PAUSE = slow ? 380 : 0;
    const rows = [...new Set(order.map((fixture) => fixture.z))];
    const startOf = (index) => index * STEP + rows.indexOf(order[index].z) * ROW_PAUSE;
    const total = startOf(order.length - 1) + STEP;
    order.forEach((fixture) => fixture.material.color.setHex(LIGHT_OFF));
    setLights(0);
    let started = null;
    const tick = (now) => {
      started ??= now + 250;   // a beat of dark first
      const elapsed = now - started;
      let lit = 0;
      order.forEach((fixture, index) => {
        const since = elapsed - startOf(index);
        const on = since > 0 && !(since < 90 && Math.floor(since / 30) % 2 === 1);   // a fluorescent flicker on the way up
        fixture.material.color.setHex(on ? LIGHT_ON : LIGHT_OFF);
        if (since > 0) lit += 1;
      });
      setLights(lit / order.length);
      renderFrame(now);
      if (lit < order.length || elapsed < total + 120) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  // ---------- switching between the room and the plain list ----------
  let roomActive = false;
  // The room takes over the page while the screen is wide enough; narrower, the list is the page again.
  function setActive(active) {
    if (drawer) {
      if (!active && drawer.classList.contains("open")) closeDrawer({ returnFocus: false });
      drawer.style.transition = "none";   // change layout without animating the drawer in or out
    }
    roomActive = active;
    document.documentElement.classList.toggle("mocr-ready", active);
    followVisualViewport();
    if (listToggle) listToggle.hidden = !active || !inRoom();
    if (drawerClose) drawerClose.hidden = !active;
    if (drawer) {
      if (active) { drawer.setAttribute("role", "dialog"); drawer.setAttribute("aria-modal", "false"); }
      else { drawer.removeAttribute("role"); drawer.removeAttribute("aria-modal"); }
      void drawer.offsetWidth;
      drawer.style.transition = "";
    }
    if (active) {
      window.scrollTo(0, 0);
      requestRender();
    }
    setFeeds();
  }

  // ---------- go ----------
  section.hidden = false;
  setActive(true);
  setMode(modeFromLocation(), { instant: true });
  let firstVisit = false;
  try { firstVisit = !localStorage.getItem(INTRO_KEY); } catch { /* storage blocked: no card */ }
  if (firstVisit && mode === "title") showIntro();
  lightsOn();
  document.documentElement.classList.remove("mocr-booting");
  // /projects/#scribe opens scribe's console; #station-capcom links from before still work.
  const hash = decodeURIComponent(window.location.hash.slice(1));
  const linked = [...panels.values()].find((panel) => panel.dataset.project === hash)?.dataset.station
    || (panels.has(hash) && !panels.get(hash).dataset.project ? hash : null)   // a position: open in the Apollo set
    || (hash.startsWith("station-") ? hash.slice(8) : null);
  if (linked && !panels.get(linked)?.dataset.project && screenSet !== "apollo") { screenSet = "apollo"; applyScreens(); }
  // #screen-left / -center / -right; a single screen's name (#screen-main) opens its group.
  const screenGroup = SCREEN_GROUP[hash.slice(7)] || hash.slice(7);
  if (hash.startsWith("screen-") && screenPanels.has(screenGroup)) {
    if (screenSet !== "apollo") { screenSet = "apollo"; applyScreens(); }
    openScreen(screenGroup, { instant: true });
  } else if (linked && stations.has(linked)) open(linked, { instant: true, focus: false });
  else paintHighlights();
  return { setActive };
}
