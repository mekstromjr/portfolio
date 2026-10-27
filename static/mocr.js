// Mission Control for /projects/: a blocky 3D model of Apollo's Mission Operations Control Room 2, drawn with Three.js.
// The section stays hidden without JavaScript, without WebGL, or on narrow screens; the catalog below it is the full list.
// Three.js loads only after those checks pass, so phones never download it.
// Rendering happens on demand (camera moves, hover, resize), never in an idle loop.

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

if (section && window.matchMedia(WIDE_ENOUGH).matches && webglAvailable()) {
  start().catch((error) => {
    console.warn("Mission Control could not start; showing the catalog only.", error);
    section.hidden = true;
  });
}

// Lunar-era MOCR 2, front row (the trench) first, left to right facing the wall screens.
// Rows follow the Smithsonian NASM console diagram; left-to-right order within a row is approximate.
const ROWS = [
  { floor: 0.0, z: -6.4, seats: ["BOOSTER", "RETRO", "FIDO", "GUIDO"] },
  { floor: 0.45, z: -3.2, seats: ["SURGEON", "CAPCOM", "EECOM", "GNC", "TELMU", "CONTROL"] },
  { floor: 0.9, z: 0.0, seats: ["INCO", "O&P", "AFLIGHT", "FLIGHT", "FAO", "NETWORK"] },
  { floor: 1.35, z: 3.2, seats: ["DFO", "HQ", "DOD", "PAO"] },
];
const CONSOLE_WIDTH = 1.55;

const COLOR = {
  backdrop: 0x1f2429,
  carpet: 0x23292e,
  riser: 0x2e353b,
  wall: 0x272d32,
  ceiling: 0x1b2024,
  consoleBody: 0x667783,
  consoleTop: 0x46525a,
  shelf: 0x8b959b,
  chair: 0x34393e,
  amber: 0xf0b23a,
};

const SANS = '"Barlow Condensed", "Arial Narrow", sans-serif';

async function start() {
  const THREE = await import("./vendor/three-0.170.0.module.min.js");
  // Text is drawn into textures, so wait for the site font rather than baking in a fallback.
  await Promise.race([document.fonts.load(`600 40px ${SANS}`), new Promise((resolve) => setTimeout(resolve, 1500))]);

  const stage = section.querySelector(".mocr-stage");
  const mount = section.querySelector(".mocr-canvas");
  const tags = new Map([...section.querySelectorAll(".mocr-tag")].map((tag) => [tag.dataset.station, tag]));
  const panels = new Map([...section.querySelectorAll(".mocr-panel")].map((panel) => [panel.dataset.station, panel]));
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "low-power" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setClearColor(COLOR.backdrop);
  mount.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(COLOR.backdrop, 22, 42);
  scene.add(new THREE.HemisphereLight(0xb7c6d1, 0x15191c, 1.9));
  const keyLight = new THREE.DirectionalLight(0xfff1dc, 1.1);
  keyLight.position.set(-4, 9, 6);
  scene.add(keyLight);

  const camera = new THREE.PerspectiveCamera(42, 16 / 9, 0.1, 80);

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

  // Console CRTs: a few shared variants of monochrome tabular readouts.
  const crtTextures = [0, 1, 2, 3].map((variant) => canvasTexture(128, 96, (ctx, w, h) => {
    ctx.fillStyle = "#0e1a16";
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = variant === 3 ? "#d9c27a" : "#b8e6c4";
    for (let line = 0; line < 9; line += 1) {
      let x = 8;
      while (x < w - 12) {
        const run = 4 + Math.floor(random() * 22);
        if (random() > 0.25) ctx.fillRect(x, 8 + line * 9.5, Math.min(run, w - 8 - x), 3);
        x += run + 5;
      }
    }
  }));

  function placardTexture(call, lit) {
    return canvasTexture(256, 64, (ctx, w, h) => {
      ctx.fillStyle = lit ? "#2a2416" : "#1c2125";
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = lit ? "#f0b23a" : "#9fb3c2";
      ctx.font = `600 42px ${SANS}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(call, w / 2, h / 2 + 2);
    });
  }

  // The big center screen: a Mercator grid with orbital ground tracks, the MOCR's signature display.
  const mapTexture = canvasTexture(1024, 480, (ctx, w, h) => {
    ctx.fillStyle = "#0d1b2a";
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = "rgba(159, 179, 194, .22)";
    ctx.lineWidth = 1;
    for (let x = 0; x <= w; x += w / 24) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); }
    for (let y = 0; y <= h; y += h / 12) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }
    ctx.strokeStyle = "rgba(159, 179, 194, .5)";
    ctx.beginPath(); ctx.moveTo(0, h / 2); ctx.lineTo(w, h / 2); ctx.stroke();
    [["#a6f25c", 0], ["#f0b23a", 1.3], ["#9fb3c2", 2.6]].forEach(([color, phase]) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = 3;
      ctx.beginPath();
      for (let x = 0; x <= w; x += 4) {
        const y = h / 2 - Math.sin((x / w) * Math.PI * 4 + phase) * h * 0.3;
        if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke();
    });
  });

  const sideTexture = canvasTexture(512, 360, (ctx, w, h) => {
    ctx.fillStyle = "#101c26";
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#9fb3c2";
    for (let line = 0; line < 14; line += 1) {
      let x = 24;
      while (x < w - 40) {
        const run = 10 + Math.floor(random() * 70);
        if (random() > 0.3) ctx.fillRect(x, 24 + line * 23, Math.min(run, w - 24 - x), 7);
        x += run + 14;
      }
    }
  });

  // ---------- geometry ----------
  const box = (w, h, d, material) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  const flat = (color) => new THREE.MeshLambertMaterial({ color });
  const glow = (map) => new THREE.MeshBasicMaterial({ map, toneMapped: false });

  const materials = {
    carpet: flat(COLOR.carpet),
    riser: flat(COLOR.riser),
    wall: flat(COLOR.wall),
    ceiling: flat(COLOR.ceiling),
    body: flat(COLOR.consoleBody),
    top: flat(COLOR.consoleTop),
    shelf: flat(COLOR.shelf),
    chair: flat(COLOR.chair),
    crt: crtTextures.map(glow),
    lamps: [0xd8503f, 0xf0b23a, 0x9fd06a, 0xe8e4d8].map((color) => new THREE.MeshBasicMaterial({ color })),
  };

  // Room shell
  const floor = box(30, 0.1, 26, materials.carpet);
  floor.position.set(0, -0.05, -1);
  scene.add(floor);
  const frontWall = box(30, 10, 0.2, materials.wall);
  frontWall.position.set(0, 5, -9.6);
  scene.add(frontWall);
  [-15, 15].forEach((x) => {
    const sideWall = box(0.2, 10, 26, materials.wall);
    sideWall.position.set(x, 5, -1);
    scene.add(sideWall);
  });
  const ceiling = box(30, 0.2, 26, materials.ceiling);
  ceiling.position.set(0, 9.6, -1);  // above the camera's highest point
  scene.add(ceiling);
  for (let strip = 0; strip < 5; strip += 1) {
    const light = box(9, 0.04, 0.35, new THREE.MeshBasicMaterial({ color: 0x5d6870 }));
    light.position.set(0, 9.48, -9 + strip * 4);
    scene.add(light);
  }

  // Wall displays: map in the middle, data screens either side, a strip of small screens above.
  const mapScreen = new THREE.Mesh(new THREE.PlaneGeometry(9.6, 4.5), glow(mapTexture));
  mapScreen.position.set(0, 3.9, -9.48);
  scene.add(mapScreen);
  [-8.3, 8.3].forEach((x) => {
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 2.95), glow(sideTexture));
    screen.position.set(x, 3.6, -9.48);
    scene.add(screen);
  });
  for (let index = 0; index < 8; index += 1) {
    const small = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.9), materials.crt[index % 4]);
    small.position.set(-6.65 + index * 1.9, 6.75, -9.48);
    scene.add(small);
  }

  // Tiered rows, consoles and chairs.
  const stations = new Map();   // station id -> { seat, highlight material, meshes }
  const pickable = [];

  ROWS.forEach((row) => {
    const rowWidth = row.seats.length * CONSOLE_WIDTH;
    if (row.floor > 0) {
      const riser = box(rowWidth + 3.2, row.floor, 3.2, materials.riser);
      riser.position.set(0, row.floor / 2, row.z + 0.85);
      scene.add(riser);
    }
    row.seats.forEach((call, index) => {
      const x = -rowWidth / 2 + CONSOLE_WIDTH * (index + 0.5);
      const id = call.toLowerCase();
      const interactive = panels.has(id);
      const group = new THREE.Group();
      group.position.set(x, row.floor, row.z);
      scene.add(group);

      const topMaterial = interactive ? materials.top.clone() : materials.top;
      const base = box(CONSOLE_WIDTH - 0.04, 0.74, 0.8, materials.body);
      base.position.set(0, 0.37, 0);
      const shelf = box(CONSOLE_WIDTH - 0.04, 0.05, 0.42, materials.shelf);
      shelf.position.set(0, 0.76, 0.5);
      const turret = box(CONSOLE_WIDTH - 0.04, 0.62, 0.5, topMaterial);
      turret.position.set(0, 1.07, -0.08);
      turret.rotation.x = -0.2;
      group.add(base, shelf, turret);

      [-0.36, 0.36].forEach((offset, screenIndex) => {
        const crt = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.36), materials.crt[(index + screenIndex + row.seats.length) % 4]);
        crt.position.set(offset, 0.06, 0.252);
        turret.add(crt);
      });
      for (let lampIndex = 0; lampIndex < 6; lampIndex += 1) {
        const lampBox = box(0.07, 0.04, 0.02, materials.lamps[Math.floor(random() * 4)]);
        lampBox.position.set(-0.45 + lampIndex * 0.18, -0.21, 0.252);
        turret.add(lampBox);
      }
      const placard = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.155), glow(placardTexture(call, interactive)));
      placard.position.set(0, 0.42, 0.06);
      placard.rotation.x = -0.35;
      turret.add(placard);

      // Chair, pushed in behind the console.
      const seat = box(0.5, 0.08, 0.48, materials.chair);
      seat.position.set(0, 0.47, 0.98);
      const back = box(0.48, 0.55, 0.08, materials.chair);
      back.position.set(0, 0.82, 1.22);
      const post = box(0.08, 0.42, 0.08, materials.chair);
      post.position.set(0, 0.22, 0.98);
      group.add(seat, back, post);

      if (interactive) {
        const meshes = [base, shelf, turret];
        meshes.forEach((mesh) => { mesh.userData.station = id; pickable.push(mesh); });
        stations.set(id, { seat: new THREE.Vector3(x, row.floor, row.z), highlight: topMaterial });
      }
    });
  });

  // ---------- camera poses ----------
  const WIDE = { position: new THREE.Vector3(-4.6, 8.4, 10.4), target: new THREE.Vector3(1.0, 0.2, -3.4), shift: 0 };
  function poseFor(id) {
    const seat = stations.get(id).seat;
    return {
      // Standing just behind the chair, looking over the console toward the wall screens.
      position: new THREE.Vector3(seat.x, seat.y + 2.05, seat.z + 2.55),
      target: new THREE.Vector3(seat.x * 0.7, seat.y + 1.15, seat.z - 8),
      shift: 1,
    };
  }

  const view = {
    position: WIDE.position.clone(),
    target: WIDE.target.clone(),
    shift: 0,   // 0 = centered; 1 = scene nudged left to clear the station panel
  };

  // ---------- rendering ----------
  const size = { width: 1, height: 1 };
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
  }

  const projected = new THREE.Vector3();
  function placeTags() {
    stations.forEach((station, id) => {
      projected.set(station.seat.x, station.seat.y + 1.62, station.seat.z - 0.1).project(camera);
      const x = (projected.x * 0.5 + 0.5) * size.width;
      const y = (-projected.y * 0.5 + 0.5) * size.height;
      tags.get(id).style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%)`;
    });
  }

  new ResizeObserver(() => {
    size.width = Math.max(1, stage.clientWidth);
    size.height = Math.max(1, stage.clientHeight);
    renderer.setSize(size.width, size.height, false);
    camera.aspect = size.width / size.height;
    camera.updateProjectionMatrix();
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
      lift: Math.min(1.4, distance * 0.08),   // arc over the consoles instead of through them
    };
    requestRender();
  }

  function stepTween(now) {
    if (!tween) return;
    if (tween.startedAt === null) tween.startedAt = now;
    const linear = Math.min(1, (now - tween.startedAt) / tween.duration);
    const t = ease(linear);
    view.position.lerpVectors(tween.from.position, tween.to.position, t);
    view.position.y += Math.sin(Math.PI * t) * tween.lift;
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
      const level = id === current ? 0.12 : id === hovered ? 0.2 : 0.07;
      station.highlight.emissive.setHex(COLOR.amber);
      station.highlight.emissiveIntensity = level;
    });
    requestRender();
  }

  function open(id, { instant = false, focus = true } = {}) {
    if (!stations.has(id)) return;
    current = id;
    panels.forEach((panel, key) => { panel.hidden = key !== id; });
    tags.forEach((tag, key) => tag.setAttribute("aria-expanded", String(key === id)));
    stage.classList.add("docked");
    history.replaceState(null, "", `#station-${id}`);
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
    flyTo(WIDE);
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
  section.addEventListener("keydown", (event) => { if (event.key === "Escape" && current) close(); });

  // Pointer picking on the canvas itself, for anyone who clicks a console rather than its tag.
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  function stationUnder(event) {
    const bounds = renderer.domElement.getBoundingClientRect();
    pointer.set(((event.clientX - bounds.left) / bounds.width) * 2 - 1, -((event.clientY - bounds.top) / bounds.height) * 2 + 1);
    raycaster.setFromCamera(pointer, camera);
    const hit = raycaster.intersectObjects(pickable, false)[0];
    return hit ? hit.object.userData.station : null;
  }
  renderer.domElement.addEventListener("pointermove", (event) => {
    const id = stationUnder(event);
    renderer.domElement.classList.toggle("pointing", Boolean(id));
    if (id !== hovered) { hovered = id; paintHighlights(); }
  });
  renderer.domElement.addEventListener("pointerleave", () => { if (hovered) { hovered = null; paintHighlights(); } });
  renderer.domElement.addEventListener("click", (event) => {
    const id = stationUnder(event);
    if (id && id !== current) open(id);
  });

  // ---------- go ----------
  section.hidden = false;
  document.documentElement.classList.add("mocr-ready");
  const linked = window.location.hash.match(/^#station-([a-z]+)$/);
  if (linked && stations.has(linked[1])) {
    open(linked[1], { instant: true, focus: false });
    section.scrollIntoView({ block: "start" });
  } else {
    paintHighlights();
  }
}
