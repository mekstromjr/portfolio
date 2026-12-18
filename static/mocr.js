// Mission Control for / and /projects/: a blocky 3D model of Apollo's Mission Operations Control Room 2, drawn with Three.js.
// The room fills the window. It stays hidden without JavaScript, without WebGL, or on narrow screens, and the project
// list is then the page, with a note saying how to see the room; with the room running, that list becomes the
// "All projects" drawer. Three.js loads only when the room starts, so phones held upright never download it.
// Turning a phone sideways (or widening a window) starts the room; narrowing again returns to the list.
// Rendering happens on demand (camera moves, drags, hover, resize, the one-second wall clock), never in an idle loop.
// Four views share the room: "title" (the home page: the name on the big front screen), "about" (pushed in to
// that screen, with About laid over it), "homelab" (the right wing's two screens) and "projects" (the consoles).
// Masthead links fly between them in place. The DSKY sits on the FLIGHT console and opens in a panel.

const section = document.querySelector(".mocr");
const WIDE_ENOUGH = "(min-width: 46rem)";   // same breakpoint the catalog headings use

function webglAvailable() {
  try {
    const probe = document.createElement("canvas");
    return Boolean(probe.getContext("webgl2") || probe.getContext("webgl"));
  } catch {
    return false;
  }
}

const note = document.querySelector(".mocr-note");
const wide = window.matchMedia(WIDE_ENOUGH);
const NOTES = {
  narrow: "This page is also a 3D model of Apollo's Mission Control, with each project at its own console. It needs a "
    + "wider screen than this one. Turning your phone sideways usually does it, or open the page on a computer.",
  unavailable: "This page is also a 3D model of Apollo's Mission Control, with each project at its own console. Your "
    + "browser couldn't start the 3D view this time, so here's the list. A recent Chrome, Safari or Firefox should show the room.",
};
function showNote(kind) {
  if (!note) return;
  note.textContent = kind ? NOTES[kind] : "";
  note.hidden = !kind;
}

let room = null;   // a promise for the running room's controls, once it has been started
// While Three.js downloads, the stage is already up and the title sits centered on it (html.mocr-booting), so the
// name is the first thing on screen; when the room is drawn, the title glides onto the big screen.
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
    if (wide.matches) launch();
    else showNote("narrow");
    wide.addEventListener("change", async () => {
      if (wide.matches) {
        showNote(null);
        if (room) (await room)?.setActive(true);
        else launch();
      } else {
        showNote("narrow");
        (await room)?.setActive(false);
      }
    });
  }
}

// ---------- the room, in meters: x across (left to right facing the screens), y up, z toward the back ----------
// Console banks follow NASA's MOCR 2 diagram, its numbered key and the Smithsonian caption: each bank is a start x
// and its positions left to right. Gaps between banks are the aisles. The trench is lowest; each row behind steps up.
const SEAT = 1.7;
const ROWS = [
  { floor: 0.0, z: -4.0, banks: [[-4.4, ["BOOSTER", "RETRO"]], [0.0, ["FIDO", "GUIDO"]]] },
  { floor: 0.35, z: -1.4, banks: [[-4.4, ["SURGEON", "CAPCOM"]], [0.0, ["EECOM", "GNC", "TELMU", "CONTROL"]]] },
  { floor: 0.7, z: 1.2, banks: [[-6.1, ["INCO", "O&P", "AFLIGHT"]], [0.0, ["FLIGHT"]], [2.7, ["FAO", "NETWORK"]]] },
  { floor: 1.05, z: 3.8, banks: [[-1.7, ["PAO", "DFO"]], [2.7, ["HQ", "DOD"]]] },
];
// #18 on the diagram: the Maintenance and Operations Supervisor, alone near the screens and turned to face across the room.
const LONE_CONSOLE = { call: "M&O", x: 5.6, z: -4.9 };
const ROOM = { left: -7.1, right: 7.8, front: -7.4, wing: -6.0, glass: 5.6, ceiling: 4.6 };
const VIEWING = { floor: 1.6, back: 9.4 };

const COLOR = {
  backdrop: 0x1f2429,
  carpet: 0xa9a48f,
  riser: 0x9c977f,
  wall: 0xcfcabb,
  sage: 0x7fa38c,
  sageDark: 0x6a8b76,
  face: 0xc5c9c1,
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
  const tags = new Map([...section.querySelectorAll(".mocr-tag")].map((tag) => [tag.dataset.station, tag]));
  const panels = new Map([...section.querySelectorAll(".mocr-panel")].map((panel) => [panel.dataset.station, panel]));
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const wallScreens = new Map([...section.querySelectorAll(".wall-screen")].map((element) => [element.dataset.screen, element]));
  const wallViews = [...section.querySelectorAll("[data-view]")];
  const dskyTag = section.querySelector(".dsky-tag");
  const dskyPanel = section.querySelector(".dsky-panel");
  let mode = "projects";

  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "low-power" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setClearColor(COLOR.backdrop);
  mount.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xfff8ec, 0x6b6656, 1.75));
  const keyLight = new THREE.DirectionalLight(0xffffff, 0.85);
  keyLight.position.set(2, 8, 4);
  scene.add(keyLight);
  const fillLight = new THREE.DirectionalLight(0xfff1dc, 0.35);
  fillLight.position.set(-6, 5, -2);
  scene.add(fillLight);

  const camera = new THREE.PerspectiveCamera(52, 16 / 9, 0.05, 60);

  // ---------- textures drawn on canvases ----------
  function canvasTexture(width, height, draw) {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    draw(canvas.getContext("2d"), width, height);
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

  function placardTexture(call, lit) {
    return canvasTexture(256, 64, (ctx, w, h) => {
      ctx.fillStyle = lit ? "#2a2416" : "#2a2f33";
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = lit ? "#f0b23a" : "#d9dcd6";
      ctx.font = `600 42px ${SANS}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(call, w / 2, h / 2 + 2);
    });
  }

  // Wall screens. Left: white data pages. Center: the trajectory plot over a cratered map. Right: TV and data.
  const wallTextures = {
    table: canvasTexture(512, 384, (ctx, w, h) => {
      ctx.fillStyle = "#ece9dc"; ctx.fillRect(0, 0, w, h);
      textLines(ctx, w, h, "#2b2b2b", { top: 22, step: 17, height: 6, margin: 24 });
    }),
    polar: canvasTexture(512, 384, (ctx, w, h) => {
      ctx.fillStyle = "#ece9dc"; ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = "#555"; ctx.lineWidth = 1.5;
      for (let radius = 30; radius < 200; radius += 34) { ctx.beginPath(); ctx.arc(w / 2, h / 2, radius, 0, Math.PI * 2); ctx.stroke(); }
      for (let angle = 0; angle < Math.PI; angle += Math.PI / 6) {
        ctx.beginPath(); ctx.moveTo(w / 2 - Math.cos(angle) * 200, h / 2 - Math.sin(angle) * 200);
        ctx.lineTo(w / 2 + Math.cos(angle) * 200, h / 2 + Math.sin(angle) * 200); ctx.stroke();
      }
      ctx.strokeStyle = "#111"; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(90, 250); ctx.lineTo(300, 160); ctx.lineTo(380, 120); ctx.stroke();
    }),
    map: canvasTexture(1024, 512, (ctx, w, h) => {
      ctx.fillStyle = "#0b1a1f"; ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = "rgba(120, 200, 190, .35)"; ctx.lineWidth = 1;
      for (let x = 40; x < w; x += 40) { ctx.beginPath(); ctx.moveTo(x, 20); ctx.lineTo(x, h - 20); ctx.stroke(); }
      for (let y = 20; y < h; y += 32) { ctx.beginPath(); ctx.moveTo(40, y); ctx.lineTo(w - 20, y); ctx.stroke(); }
      ctx.strokeStyle = "#5fe0d0"; ctx.lineWidth = 2;
      for (let crater = 0; crater < 150; crater += 1) {
        ctx.beginPath();
        ctx.arc(50 + random() * (w - 80), h * 0.46 + random() * h * 0.5, 4 + random() * 16, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.strokeStyle = "#e6e07a"; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(40, h * 0.72); ctx.lineTo(w - 20, h * 0.7); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(40, h * 0.27); ctx.lineTo(w - 20, h * 0.26); ctx.stroke();
    }),
    sites: canvasTexture(512, 384, (ctx, w, h) => {
      ctx.fillStyle = "#0b1a1f"; ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = "#5fe0d0"; ctx.lineWidth = 2;
      for (let crater = 0; crater < 55; crater += 1) {
        ctx.beginPath(); ctx.arc(20 + random() * (w - 40), 20 + random() * (h - 40), 4 + random() * 22, 0, Math.PI * 2); ctx.stroke();
      }
    }),
    tv: canvasTexture(512, 384, (ctx, w, h) => {
      const gradient = ctx.createRadialGradient(w * 0.55, h * 0.55, 10, w * 0.5, h * 0.5, w * 0.6);
      gradient.addColorStop(0, "#9aa4a3"); gradient.addColorStop(0.35, "#3c4344"); gradient.addColorStop(1, "#111515");
      ctx.fillStyle = gradient; ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = "rgba(230, 240, 235, .7)";
      ctx.fillRect(w * 0.52, h * 0.52, 60, 28); ctx.fillRect(w * 0.3, h * 0.66, 40, 14);
    }),
  };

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
  function clockTexture(label, value, units) {
    return canvasTexture(512, 96, (ctx, w, h) => drawClock(ctx, w, h, label, value, units));
  }
  // A clock that keeps time: redrawn once a second while the room is on screen.
  const liveClocks = [];
  function liveClockTexture(label, units, value) {
    const texture = canvasTexture(512, 96, (ctx, w, h) => drawClock(ctx, w, h, label, value(), units));
    liveClocks.push(() => {
      const canvas = texture.image;
      drawClock(canvas.getContext("2d"), canvas.width, canvas.height, label, value(), units);
      texture.needsUpdate = true;
    });
    return texture;
  }
  // GMT as the real wall clock showed it: day of the year, then hours, minutes and seconds.
  function gmtNow() {
    const now = new Date();
    const dayOfYear = Math.floor((now - Date.UTC(now.getUTCFullYear(), 0, 0)) / 86400000);
    const two = (n) => String(n).padStart(2, "0");
    return `${String(dayOfYear).padStart(3, "0")}:${two(now.getUTCHours())}:${two(now.getUTCMinutes())}:${two(now.getUTCSeconds())}`;
  }

  const ceilingTexture = canvasTexture(256, 256, (ctx, w, h) => {
    ctx.fillStyle = "#e3e1d8"; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = "#bdbab0"; ctx.lineWidth = 2;
    for (let x = 0; x <= w; x += 64) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); }
    for (let y = 0; y <= h; y += 64) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }
    ctx.fillStyle = "#3a3c3a"; ctx.fillRect(140, 12, 40, 40);
    ctx.fillStyle = "#fbfaf2"; ctx.fillRect(6, 136, 116, 50);
  });
  ceilingTexture.wrapS = ceilingTexture.wrapT = THREE.RepeatWrapping;
  ceilingTexture.repeat.set(6, 5);

  // Grey wall panels below the screens and along the side walls; repeat is set per wall length.
  function wallPanels(length) {
    const texture = canvasTexture(256, 128, (ctx, w, h) => {
      ctx.fillStyle = "#b2b1a8"; ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = "#9c9b92";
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
  const glow = (map) => new THREE.MeshBasicMaterial({ map, toneMapped: false });
  const at = (mesh, x, y, z) => { mesh.position.set(x, y, z); return mesh; };

  const materials = {
    carpet: flat(COLOR.carpet),
    riser: flat(COLOR.riser),
    wall: flat(COLOR.wall),
    black: flat(COLOR.black),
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

  [ROOM.left, ROOM.right].forEach((x, side) => {
    const inward = side ? -1 : 1;
    const depth = VIEWING.back - ROOM.wing;
    const middleZ = (VIEWING.back + ROOM.wing) / 2;
    scene.add(at(box(0.2, ROOM.ceiling, depth, materials.wall), x - inward * 0.1, ROOM.ceiling / 2, middleZ));
    const panels = plane(depth, 2.4, wallPanels(depth));
    panels.rotation.y = inward * Math.PI / 2;
    scene.add(at(panels, x + inward * 0.005, 1.2, middleZ));
    // A line of mission patches high on the side walls.
    for (let patch = 0; patch < 7; patch += 1) {
      const disc = new THREE.Mesh(new THREE.CircleGeometry(0.22, 20), flat(pick([0x22386b, 0x8a2a2a, 0xe6e1cf, 0xc59a3a, 0x2f5f8a])));
      disc.rotation.y = inward * Math.PI / 2;
      scene.add(at(disc, x + inward * 0.01, 3.7, ROOM.wing + 1.6 + patch * 1.6));
    }
  });

  const screenCorners = new Map();   // "main" and "side": the two center screens' corners, top-left clockwise
  // Front: a flat center section and two angled wings, as on the floor plan. Grey panels below, screens, clocks above.
  function wallSection(x1, z1, x2, z2, screens, clocks) {
    const length = Math.hypot(x2 - x1, z2 - z1);
    const group = new THREE.Group();
    group.position.set((x1 + x2) / 2, 0, (z1 + z2) / 2);
    group.rotation.y = -Math.atan2(z2 - z1, x2 - x1);
    scene.add(group);
    group.add(at(box(length, ROOM.ceiling, 0.2, materials.wall), 0, ROOM.ceiling / 2, -0.1));
    group.add(at(plane(length, 1.7, wallPanels(length)), 0, 0.85, 0.005));
    group.add(at(box(length, 2.1, 0.08, materials.black), 0, 2.75, 0.04));
    let x = -length / 2 + 0.12;
    group.updateMatrixWorld(true);
    screens.forEach(([width, texture, name]) => {
      group.add(at(plane(width, 1.8, glow(texture)), x + width / 2, 2.75, 0.085));
      if (name) {
        screenCorners.set(name, [[x, 3.65], [x + width, 3.65], [x + width, 1.85], [x, 1.85]]
          .map(([cx, cy]) => group.localToWorld(new THREE.Vector3(cx, cy, 0.09))));
      }
      x += width + 0.08;
    });
    group.add(at(box(length, 0.5, 0.08, materials.black), 0, 4.05, 0.04));
    clocks.forEach(([offset, texture]) => group.add(at(plane(1.7, 0.32, glow(texture)), offset, 4.05, 0.085)));
  }
  const centerLeft = -3.0;
  const centerRight = 3.7;
  // The two center clocks carry the homelab's own numbers (from content/site.yaml) instead of mission times.
  wallSection(ROOM.left, ROOM.wing, centerLeft, ROOM.front, [[2.0, wallTextures.table], [2.0, wallTextures.polar]],
    [[0, liveClockTexture("GMT", "DAY  HR  MIN  SEC", gmtNow)]]);
  wallSection(centerLeft, ROOM.front, centerRight, ROOM.front, [[4.3, wallTextures.map, "main"], [2.1, wallTextures.sites, "side"]],
    [[-1.4, clockTexture("PODS", section.dataset.pods || "", "RUNNING IN THE CLUSTER")],
      [1.6, clockTexture("MRS", section.dataset.mrs || "", "MERGED")]]);
  wallSection(centerRight, ROOM.front, ROOM.right, ROOM.wing, [[2.0, wallTextures.tv, "wingA"], [2.0, wallTextures.table, "wingB"]],
    [[0, clockTexture("AOS", "000:12:40", "HR  MIN  SEC")]]);

  // Back: the glass-fronted viewing room, raised behind the last row.
  const backFloor = ROWS[ROWS.length - 1].floor;
  scene.add(at(box(roomWidth, 2.3 - backFloor, 0.2, materials.wall), roomMidX, backFloor + (2.3 - backFloor) / 2, ROOM.glass));
  // A header strip only: the camera often stands in the viewing room, where window mullions would block the view.
  scene.add(at(box(roomWidth, 0.12, 0.1, materials.black), roomMidX, ROOM.ceiling - 0.06, ROOM.glass));
  const glass = plane(roomWidth, ROOM.ceiling - 2.3, new THREE.MeshBasicMaterial({ color: 0x9fbfcf, transparent: true, opacity: 0.08, depthWrite: false }));
  scene.add(at(glass, roomMidX, (ROOM.ceiling + 2.3) / 2, ROOM.glass));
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
  const dskyPoint = new THREE.Vector3();   // where the DSKY sits, in world space
  // Its face: gray case, the lamp panel at the left, the green display at the right, the keypad below.
  const dskyTexture = canvasTexture(240, 272, (ctx, w, h) => {
    ctx.fillStyle = "#8d9394"; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#2a2d2e"; ctx.fillRect(10, 10, w - 20, 130);
    for (let row = 0; row < 7; row += 1) {
      for (let column = 0; column < 2; column += 1) {
        ctx.fillStyle = (row + column) % 3 === 0 ? "#e8d9a8" : "#d9dcd2";
        ctx.fillRect(18 + column * 52, 16 + row * 17, 46, 12);
      }
    }
    ctx.fillStyle = "#0d1a0d"; ctx.fillRect(126, 16, 98, 118);
    ctx.fillStyle = "#a6f25c";
    for (let line = 0; line < 5; line += 1) ctx.fillRect(134, 24 + line * 22, line < 2 ? 36 : 82, 12);
    ctx.fillStyle = "#c9ccc6";
    for (let row = 0; row < 3; row += 1) {
      for (let column = 0; column < 7; column += 1) ctx.fillRect(14 + column * 31, 152 + row * 38, 26, 30);
    }
  });
  const pickable = [];

  function chairAt(group, x) {
    group.add(at(box(0.5, 0.08, 0.48, materials.chair), x, 0.47, 1.0));
    group.add(at(box(0.48, 0.48, 0.07, materials.chair), x, 0.8, 1.24));
    group.add(at(box(0.06, 0.38, 0.06, materials.chrome), x, 0.24, 1.0));
    group.add(at(box(0.62, 0.04, 0.06, materials.chrome), x, 0.03, 1.0));
    group.add(at(box(0.06, 0.04, 0.62, materials.chrome), x, 0.03, 1.0));
    [-0.26, 0.26].forEach((offset) => group.add(at(box(0.05, 0.05, 0.4, materials.chrome), x + offset, 0.66, 1.02)));
  }

  const stationId = (call) => call.toLowerCase().replace(/[^a-z]/g, "");   // "O&P" -> "op", as in build.py

  // A screenshot on a console CRT, tinted and scanlined to sit with the room's 1969 displays. The generated page
  // shows until the image arrives, and stays if it never does.
  function screenshotMaterial(url, generated) {
    const material = glow(generated.map);
    const image = new Image();
    image.addEventListener("load", () => {
      material.map = canvasTexture(256, 192, (ctx, w, h) => {
        const scale = Math.max(w / image.naturalWidth, h / image.naturalHeight);
        const drawnWidth = image.naturalWidth * scale;
        ctx.drawImage(image, (w - drawnWidth) / 2, 0, drawnWidth, image.naturalHeight * scale);
        ctx.globalCompositeOperation = "multiply";
        ctx.fillStyle = "#c6dcf2";
        ctx.fillRect(0, 0, w, h);
        ctx.globalCompositeOperation = "source-over";
        ctx.fillStyle = "rgba(12, 28, 52, 0.22)";
        for (let y = 0; y < h; y += 3) ctx.fillRect(0, y, w, 1);
        const vignette = ctx.createRadialGradient(w / 2, h / 2, h * 0.35, w / 2, h / 2, w * 0.72);
        vignette.addColorStop(0, "rgba(0, 0, 0, 0)");
        vignette.addColorStop(1, "rgba(0, 0, 0, 0.4)");
        ctx.fillStyle = vignette;
        ctx.fillRect(0, 0, w, h);
      });
      material.needsUpdate = true;
      requestRender();
    });
    image.src = url;
    return material;
  }

  function bank(row, startX, calls, variant, turn = 0) {
    const width = calls.length * SEAT;
    const group = new THREE.Group();
    group.position.set(startX + width / 2, row.floor, row.z);
    group.rotation.y = turn;
    scene.add(group);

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
      const interactive = panels.has(id);

      // Upright face: two CRTs in black bezels, lamp columns beside and between them. A project's screenshots,
      // where it has them, replace the generated pages on its own console.
      const screens = interactive ? [panels.get(id).dataset.screen, panels.get(id).dataset.screenSecond] : [];
      [-0.42, 0.42].forEach((offset, screenIndex) => {
        group.add(at(box(0.46, 0.36, 0.04, materials.bezel), x + offset, 1.06, -0.3));
        const generated = materials.crt[Math.floor(random() * 4)];
        const material = screens[screenIndex] ? screenshotMaterial(screens[screenIndex], generated) : generated;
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

      if (call === "FLIGHT" && dskyPanel) {
        // The DSKY, standing on the right of the desk and tilted back toward the chair.
        const unit = at(box(0.3, 0.34, 0.06, flat(0xffffff, dskyTexture)), x + 0.5, 0.92, 0.12);
        unit.rotation.x = -0.45;
        unit.userData.dsky = true;
        group.add(unit);
        pickable.push(unit);
        group.updateMatrixWorld(true);
        dskyPoint.copy(unit.getWorldPosition(new THREE.Vector3()));
      }
      // Position name on top, lit amber where a station holds projects.
      group.add(at(plane(0.52, 0.13, glow(placardTexture(call, interactive))), x, 1.555, -0.36));
      if (interactive) {
        const colors = LAMP[panels.get(id).dataset.status] || LAMP["in-progress"];
        const lamp = new THREE.MeshBasicMaterial({ color: colors.idle, toneMapped: false });
        group.add(at(box(SEAT - 0.5, 0.022, 0.02, lamp), x, 1.465, -0.345));
        const target = at(box(SEAT, 1.6, 1.4, materials.hidden), x, 0.8, -0.15);
        target.userData.station = id;
        group.add(target);
        pickable.push(target);
        stations.set(id, { seat: new THREE.Vector3(group.position.x + x, row.floor, row.z), lamp, colors });
      }
    });
  }

  ROWS.forEach((row, rowIndex) => row.banks.forEach(([startX, calls]) => bank(row, startX, calls, rowIndex)));
  bank({ floor: 0, z: LONE_CONSOLE.z }, LONE_CONSOLE.x - SEAT / 2, [LONE_CONSOLE.call], 0, Math.PI / 2);

  // ---------- camera: an orbit around the room's center, kept inside the walls ----------
  const ORBIT_TARGET = new THREE.Vector3(0.4, 0.8, -1.6);
  const ORBIT_HOME = { azimuth: -0.6, elevation: 0.36, radius: 11 };   // back-left corner, like the 1968 photo
  const ORBIT_LIMITS = { elevation: [0.24, 1.2], radius: [4, 12] };
  const INSIDE = {
    min: new THREE.Vector3(ROOM.left + 0.35, 0.4, ROOM.wing + 0.4),
    max: new THREE.Vector3(ROOM.right - 0.35, ROOM.ceiling - 0.3, VIEWING.back - 0.5),   // the viewing room is open to the camera
  };
  const orbit = { ...ORBIT_HOME };

  function distanceToWalls(origin, direction) {
    let limit = Infinity;
    ["x", "y", "z"].forEach((axis) => {
      if (direction[axis] > 1e-6) limit = Math.min(limit, (INSIDE.max[axis] - origin[axis]) / direction[axis]);
      else if (direction[axis] < -1e-6) limit = Math.min(limit, (INSIDE.min[axis] - origin[axis]) / direction[axis]);
    });
    return limit;
  }

  function orbitPose() {
    const direction = new THREE.Vector3(
      Math.cos(orbit.elevation) * Math.sin(orbit.azimuth),
      Math.sin(orbit.elevation),
      Math.cos(orbit.elevation) * Math.cos(orbit.azimuth),
    );
    const radius = Math.min(orbit.radius, distanceToWalls(ORBIT_TARGET, direction));
    return { position: ORBIT_TARGET.clone().addScaledVector(direction, radius), target: ORBIT_TARGET.clone(), shift: 0 };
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
  const halfFov = Math.tan((camera.fov * Math.PI) / 360);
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
    const aspect = Math.max(stage.clientWidth, 1) / Math.max(stage.clientHeight, 1);
    const { center, normal, width, height } = screenBox(names);
    const wanted = Math.max(width / (widthShare * 2 * halfFov * aspect), height / (heightShare * 2 * halfFov));
    const room = distanceToWalls(center.clone().addScaledVector(normal, 0.2), normal) + 0.2;
    const distance = Math.min(wanted, room);
    const position = center.clone().addScaledVector(normal, distance);
    position.y += lift;
    return { position, target: new THREE.Vector3(center.x, center.y + lift - tilt, center.z), shift: 0 };
  }
  const titlePose = () => wallPose(["main"], 0.48, 0.3, 0.9, 1.7);
  // Wide windows fit both center screens (About and the portrait); squarer ones give About the whole width.
  const aboutPose = () => (stage.clientWidth / Math.max(stage.clientHeight, 1) >= 1.5
    ? wallPose(["main", "side"], 0.94, 0.7, 0.12, 0.12)
    : wallPose(["main"], 0.96, 0.7, 0.12, 0.12));
  const homelabPose = () => wallPose(["wingA", "wingB"], 0.88, 0.6, 0.12, 0.12);
  const WALL_POSES = { title: () => titlePose(), about: () => aboutPose(), homelab: () => homelabPose() };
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
    placeTags();
    placeWalls();
    placeDskyTag();
  }

  function placeDskyTag() {
    if (!dskyTag) return;
    corner.copy(dskyPoint).project(camera);
    const x = (corner.x * 0.5 + 0.5) * size.width;
    const y = (-corner.y * 0.5 + 0.5) * size.height;
    const visible = mode === "projects" && !current && corner.z < 1 && x > 0 && x < size.width && y > size.top + 30 && y < size.height;
    dskyTag.hidden = !visible;
    dskyTag.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
  }

  const corner = new THREE.Vector3();
  function placeWalls() {
    wallScreens.forEach((element, name) => {
      let left = Infinity; let right = -Infinity; let top = Infinity; let bottom = -Infinity;
      screenCorners.get(name).forEach((point) => {
        corner.copy(point).project(camera);
        const x = (corner.x * 0.5 + 0.5) * size.width;
        const y = (-corner.y * 0.5 + 0.5) * size.height;
        left = Math.min(left, x); right = Math.max(right, x); top = Math.min(top, y); bottom = Math.max(bottom, y);
      });
      element.style.transform = `translate(${left.toFixed(1)}px, ${top.toFixed(1)}px)`;
      element.style.width = `${(right - left).toFixed(1)}px`;
      element.style.height = `${(bottom - top).toFixed(1)}px`;
      element.style.setProperty("--h", `${(bottom - top).toFixed(1)}px`);
    });
  }

  // Each tag's ring sits on its console's name placard; a 45-degree leader runs up to the project name.
  // Labels are placed nearest console first. Each tries short to long leaders, leaning away from the middle of the
  // view first, and takes the first spot that overlaps no label already placed and stays inside the view.
  const LEADERS = [26, 46, 66, 86];
  const labelSize = new Map();   // station id -> { width, height } of the name alone, measured once fonts are in
  const projected = new THREE.Vector3();
  function measureLabels() {
    tags.forEach((tag, id) => {
      const name = tag.querySelector(".mocr-tag-name");
      labelSize.set(id, { width: name.offsetWidth, height: name.offsetHeight });
    });
  }
  function placeTags() {
    const points = [];
    stations.forEach((station, id) => {
      projected.set(station.seat.x, station.seat.y + 1.6, station.seat.z - 0.36).project(camera);
      points.push({
        id,
        x: (projected.x * 0.5 + 0.5) * size.width,
        y: (-projected.y * 0.5 + 0.5) * size.height,
        depth: projected.z,
      });
    });
    points.sort((a, b) => a.depth - b.depth);
    const placed = [];
    const overlaps = (box) => placed.some((other) => box.left < other.right + 4 && box.right > other.left - 4
      && box.top < other.bottom + 3 && box.bottom > other.top - 3);
    points.forEach(({ id, x, y, depth }) => {
      const tag = tags.get(id);
      const onScreen = depth < 1 && x > 0 && x < size.width && y > size.top + 40 && y < size.height;
      tag.classList.toggle("offscreen", !onScreen);
      if (!onScreen) return;
      const { width, height } = labelSize.get(id);
      const sides = x < size.width / 2 ? [true, false] : [false, true];   // true: label to the left of the ring
      let choice = null;
      for (const leader of LEADERS) {
        for (const leanLeft of sides) {
          const left = leanLeft ? x - leader - width : x + leader;
          const box = { left, right: left + width, top: y - leader - height, bottom: y - leader };
          const inside = box.left >= 4 && box.right <= size.width - 4 && box.top >= size.top + 6;
          if (inside && !overlaps(box)) { choice = { leader, leanLeft, box }; break; }
          if (!choice && inside) choice = { leader, leanLeft, box, fallback: true };
        }
        if (choice && !choice.fallback) break;
      }
      choice ||= { leader: LEADERS[0], leanLeft: sides[0], box: { left: x, right: x, top: y, bottom: y } };
      placed.push(choice.box);
      tag.classList.toggle("lean-left", choice.leanLeft);
      tag.style.setProperty("--leader", `${choice.leader}px`);
      tag.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
    });
  }

  new ResizeObserver(() => {
    size.width = Math.max(1, stage.clientWidth);
    size.height = Math.max(1, stage.clientHeight);
    size.top = masthead ? masthead.getBoundingClientRect().bottom - stage.getBoundingClientRect().top : 0;
    renderer.setSize(size.width, size.height, false);
    camera.aspect = size.width / size.height;
    camera.updateProjectionMatrix();
    if (mode !== "projects" && !tween) flyTo(poseForMode(mode), true);   // the wall shots are fitted to the window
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
      return;
    }
    const distance = view.position.distanceTo(pose.position);
    tween = {
      from: { position: view.position.clone(), target: view.target.clone(), shift: view.shift },
      to: pose,
      startedAt: null,
      duration: 900 + Math.min(distance, 20) * 45,
      lift: Math.min(0.9, distance * 0.06),   // arc over the consoles instead of through them
    };
    requestRender();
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
  let current = null;
  let hovered = null;

  function paintHighlights() {
    stations.forEach((station, id) => {
      station.lamp.color.setHex(id === current || id === hovered ? station.colors.hot : station.colors.idle);
      tags.get(id).classList.toggle("hot", id === hovered);
    });
    requestRender();
  }

  function open(id, { instant = false, focus = true } = {}) {
    if (!stations.has(id)) return;
    closeDsky({ returnFocus: false });
    current = id;
    panels.forEach((panel, key) => { panel.hidden = key !== id; });
    tags.forEach((tag, key) => tag.setAttribute("aria-expanded", String(key === id)));
    stage.classList.add("docked");
    history.replaceState(null, "", `#${panels.get(id).dataset.project}`);
    paintHighlights();
    flyTo(poseFor(id), instant);
    if (focus) panels.get(id).focus({ preventScroll: true });
  }

  function close() {
    if (!current) return;
    const previous = current;
    current = null;
    panels.forEach((panel) => { panel.hidden = true; });
    tags.forEach((tag) => tag.setAttribute("aria-expanded", "false"));
    stage.classList.remove("docked");
    history.replaceState(null, "", window.location.pathname + window.location.search);
    paintHighlights();
    flyTo(orbitPose());
    tags.get(previous).focus({ preventScroll: true });
  }

  tags.forEach((tag, id) => {
    tag.setAttribute("aria-expanded", "false");
    tag.addEventListener("click", () => open(id));
    tag.addEventListener("pointerenter", () => { hovered = id; paintHighlights(); });
    tag.addEventListener("pointerleave", () => { hovered = null; paintHighlights(); });
    tag.addEventListener("focus", () => { hovered = id; paintHighlights(); });
    tag.addEventListener("blur", () => { hovered = null; paintHighlights(); });
  });
  section.querySelectorAll(".mocr-back").forEach((button) => button.addEventListener("click", close));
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
    if (dskyPanel && !dskyPanel.hidden) closeDsky();
    else if (drawer?.classList.contains("open")) closeDrawer();
    else if (current) close();
    else if (mode === "about" || mode === "homelab") setMode("title", { push: true });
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
  const isHome = () => Math.abs(orbit.azimuth - ORBIT_HOME.azimuth) < 1e-3
    && Math.abs(orbit.elevation - ORBIT_HOME.elevation) < 1e-3 && Math.abs(orbit.radius - ORBIT_HOME.radius) < 1e-3;

  function moveOrbit(change) {
    if (current || mode !== "projects") return;
    orbit.azimuth += change.azimuth || 0;
    orbit.elevation = Math.min(ORBIT_LIMITS.elevation[1], Math.max(ORBIT_LIMITS.elevation[0], orbit.elevation + (change.elevation || 0)));
    orbit.radius = Math.min(ORBIT_LIMITS.radius[1], Math.max(ORBIT_LIMITS.radius[0], orbit.radius + (change.radius || 0)));
    tween = null;
    const pose = orbitPose();
    view.position.copy(pose.position);
    view.target.copy(pose.target);
    view.shift = 0;
    resetButton.hidden = isHome();
    requestRender();
  }

  resetButton.addEventListener("click", () => {
    Object.assign(orbit, ORBIT_HOME);
    resetButton.hidden = true;
    flyTo(orbitPose());
    mount.focus({ preventScroll: true });
  });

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

  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const canvas = renderer.domElement;
  // A station id, "dsky" for the DSKY on the FLIGHT desk (which wins over FLIGHT's own target), or null.
  function stationUnder(event) {
    const bounds = canvas.getBoundingClientRect();
    pointer.set(((event.clientX - bounds.left) / bounds.width) * 2 - 1, -((event.clientY - bounds.top) / bounds.height) * 2 + 1);
    raycaster.setFromCamera(pointer, camera);
    const hits = raycaster.intersectObjects(pickable, false);
    if (hits.some((hit) => hit.object.userData.dsky)) return "dsky";
    return hits[0] ? hits[0].object.userData.station : null;
  }

  let press = null;   // set while a pointer is down; a press that moves more than a few pixels is a drag, not a click
  canvas.addEventListener("pointerdown", (event) => {
    if (event.button !== 0) return;
    press = { x: event.clientX, y: event.clientY, lastX: event.clientX, lastY: event.clientY, dragging: false };
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener("pointermove", (event) => {
    if (press) {
      if (!press.dragging && !current && Math.hypot(event.clientX - press.x, event.clientY - press.y) > 5) {
        press.dragging = true;
        canvas.classList.add("dragging");
      }
      if (press.dragging) {
        moveOrbit({ azimuth: -(event.clientX - press.lastX) * 0.006, elevation: (event.clientY - press.lastY) * 0.004 });
        press.lastX = event.clientX;
        press.lastY = event.clientY;
        return;
      }
    }
    const under = stationUnder(event);
    canvas.classList.toggle("pointing", Boolean(under) && mode === "projects");
    const id = under === "dsky" ? null : under;
    if (id !== hovered) { hovered = id; paintHighlights(); }
  });
  function release(event) {
    if (!press) return;
    const wasDrag = press.dragging;
    press = null;
    canvas.classList.remove("dragging");
    if (event.type === "pointerup" && !wasDrag) {
      const id = stationUnder(event);
      if (id === "dsky") {
        if (mode === "projects") openDsky();
      } else if (id && id !== current) {
        if (mode !== "projects") setMode("projects", { push: true });
        open(id);
      }
    }
  }
  canvas.addEventListener("pointerup", release);
  canvas.addEventListener("pointercancel", release);
  canvas.addEventListener("pointerleave", () => { if (!press && hovered) { hovered = null; paintHighlights(); } });

  // ---------- views: the title shot, About, and the consoles ----------
  const mastheadLinks = [...document.querySelectorAll(".masthead a")];
  const PATHS = { title: "/", about: "/#about", homelab: "/#homelab", projects: "/projects/" };
  const siteTitle = document.title.replace(/^Projects · /, "");
  const TITLES = { title: siteTitle, about: `About · ${siteTitle}`, homelab: `Homelab · ${siteTitle}`, projects: `Projects · ${siteTitle}` };
  function modeFromLocation() {
    if (window.location.pathname.startsWith("/projects")) return "projects";
    if (window.location.hash === "#about") return "about";
    return window.location.hash === "#homelab" ? "homelab" : "title";
  }
  // Masthead and wall links that the room answers in place. The full /homelab/ page stays a page; only the
  // masthead's Homelab link flies to the wall screens (which link on to the full tour).
  function modeForLink(link) {
    const url = new URL(link.href, window.location.href);
    if (url.origin !== window.location.origin) return null;
    if (url.pathname === "/projects/") return "projects";
    if (url.pathname === "/homelab/" && link.closest(".masthead")) return "homelab";
    if (url.pathname === "/") return { "#about": "about", "#homelab": "homelab" }[url.hash] || "title";
    return null;
  }
  function openDsky() {
    if (!dskyPanel) return;
    dskyPanel.hidden = false;
    dskyTag.setAttribute("aria-expanded", "true");
    stage.classList.add("dsky-open");
    dskyPanel.querySelector(".dsky")?.dispatchEvent(new CustomEvent("dsky:open"));
    dskyPanel.focus({ preventScroll: true });
    requestRender();
  }
  function closeDsky({ returnFocus = true } = {}) {
    if (!dskyPanel || dskyPanel.hidden) return;
    dskyPanel.hidden = true;
    dskyTag.setAttribute("aria-expanded", "false");
    stage.classList.remove("dsky-open");
    if (returnFocus && !dskyTag.hidden) dskyTag.focus({ preventScroll: true });
    requestRender();
  }
  dskyTag?.addEventListener("click", () => (dskyPanel.hidden ? openDsky() : closeDsky()));
  dskyPanel?.querySelector(".dsky-close").addEventListener("click", () => closeDsky());
  function setMode(next, { instant = false, push = false } = {}) {
    if (next !== "projects" && current) {
      current = null;
      panels.forEach((panel) => { panel.hidden = true; });
      tags.forEach((tag) => tag.setAttribute("aria-expanded", "false"));
      stage.classList.remove("docked");
      paintHighlights();
    }
    if (next !== "projects" && drawer?.classList.contains("open")) closeDrawer({ returnFocus: false });
    closeDsky({ returnFocus: false });
    mode = next;
    stage.dataset.mode = next;
    wallViews.forEach((element) => { element.hidden = element.dataset.view !== next; });
    if (listToggle) listToggle.hidden = next !== "projects";
    mastheadLinks.forEach((link) => {
      if (modeForLink(link) === next && link.closest("nav")) link.setAttribute("aria-current", "page");
      else if (link.closest("nav") && modeForLink(link)) link.removeAttribute("aria-current");
    });
    document.title = TITLES[next];
    if (push) history.pushState({ mode: next }, "", PATHS[next]);
    flyTo(poseForMode(next), instant);
    if (!instant) section.querySelector({ about: ".wall-about", homelab: ".wall-homelab" }[next] || "none")?.focus({ preventScroll: true });
  }
  document.querySelectorAll(".masthead a, .wall-cta a").forEach((link) => link.addEventListener("click", (event) => {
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
    const station = [...panels.values()].find((panel) => panel.dataset.project === slug)?.dataset.station;
    if (next === "projects" && station) open(station, { focus: false });
  });
  setInterval(() => {
    if (!roomActive || document.hidden || !liveClocks.length) return;
    liveClocks.forEach((redraw) => redraw());
    requestRender();
  }, 1000);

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
    if (listToggle) listToggle.hidden = !active || mode !== "projects";
    if (drawerClose) drawerClose.hidden = !active;
    if (drawer) {
      if (active) { drawer.setAttribute("role", "dialog"); drawer.setAttribute("aria-modal", "false"); }
      else { drawer.removeAttribute("role"); drawer.removeAttribute("aria-modal"); }
      void drawer.offsetWidth;
      drawer.style.transition = "";
    }
    if (active) {
      window.scrollTo(0, 0);
      measureLabels();
      requestRender();
    }
  }

  // ---------- go ----------
  section.hidden = false;
  wallScreens.forEach((element) => element.classList.add("boot-move"));
  setActive(true);
  setMode(modeFromLocation(), { instant: true });
  document.documentElement.classList.remove("mocr-booting");
  setTimeout(() => document.documentElement.classList.add("mocr-live"), 30);   // after the first frame is drawn
  setTimeout(() => wallScreens.forEach((element) => element.classList.remove("boot-move")), 1200);
  // /projects/#scribe opens scribe's console; #station-capcom links from before still work.
  const hash = decodeURIComponent(window.location.hash.slice(1));
  const linked = [...panels.values()].find((panel) => panel.dataset.project === hash)?.dataset.station
    || (hash.startsWith("station-") ? hash.slice(8) : null);
  if (linked && stations.has(linked)) open(linked, { instant: true, focus: false });
  else paintHighlights();
  return { setActive };
}
