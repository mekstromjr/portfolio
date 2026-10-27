// DSKY navigation for the home page. Without this script the page is plain stacked sections with jump links.
// Verb/noun entry follows the real Block II DSKY: VERB, two digits, NOUN, two digits, ENTR.
// Real codes kept: V35 (lamp test) and V16 N36 (clock). V06 N01-N05 are this site's sections.
(() => {
  "use strict";
  const dsky = document.querySelector(".dsky");
  if (!dsky) return;
  document.documentElement.classList.add("js");

  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const legend = document.querySelector(".dsky-legend");
  const panels = [...document.querySelectorAll(".program-panel")];
  const links = [...document.querySelectorAll(".program-link")];
  const panelByNoun = new Map(panels.map((panel) => [panel.dataset.noun, panel]));
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, reduceMotion ? 0 : ms));

  const digitsOf = (reg) => [...dsky.querySelectorAll(`.dg[data-reg="${reg}"]`)];
  const signOf = (reg) => dsky.querySelector(`.sg[data-reg="${reg}"]`);
  const lamp = (name) => dsky.querySelector(`[data-lamp="${name}"]`);

  function setDigit(element, character) {
    element.classList.remove(...[..."0123456789"].map((d) => "d" + d));
    if (character >= "0" && character <= "9") element.classList.add("d" + character);
  }
  function setPair(reg, text) {
    const padded = (text || "").padEnd(2, " ");
    digitsOf(reg).forEach((element, index) => setDigit(element, padded[index]));
  }
  function setRegister(reg, value) {
    const sign = signOf(reg);
    sign.classList.toggle("plus", value[0] === "+");
    sign.classList.toggle("minus", value[0] === "-");
    const body = value ? value.slice(1).padStart(5, "0") : "     ";
    digitsOf(reg).forEach((element, index) => setDigit(element, value ? body[index] : " "));
  }
  const setLamp = (name, on) => lamp(name)?.classList.toggle("on", on);

  // What each register holds: shown by the "i" beside it and announced to screen readers.
  function setVerbNoun(text) {
    dsky.querySelector("#tip-vn .reg-tip-text").textContent = text;
  }
  function setRegisterLabels(labels, prefix = "") {
    closeTips();
    ["r1", "r2", "r3"].forEach((reg, index) => {
      const marker = dsky.querySelector(`.reg-info[data-reg="${reg}"]`);
      const text = dsky.querySelector(`#tip-${reg} .reg-tip-text`);
      text.textContent = labels[index] || "";
      marker.hidden = !labels[index];
    });
    const spoken = labels.map((label, index) => (label ? `R${index + 1}: ${label}` : "")).filter(Boolean).join(" · ");
    legend.textContent = [prefix, spoken || "Registers clear."].filter(Boolean).join(". ");
  }
  function closeTips() {
    dsky.querySelectorAll(".tip-host.open").forEach((row) => row.classList.remove("open"));
  }
  dsky.querySelectorAll(".reg-info").forEach((marker) => marker.addEventListener("click", (event) => {
    event.stopPropagation();
    const row = marker.closest(".tip-host");
    const wasOpen = row.classList.contains("open");
    closeTips();
    row.classList.toggle("open", !wasOpen);
  }));
  document.addEventListener("click", closeTips);
  document.addEventListener("keydown", (event) => { if (event.key === "Escape") closeTips(); });

  // Display state the panel returns to after a lamp test.
  let shown = { verb: "06", noun: "01", r1: "", r2: "", r3: "" };
  function render(state) {
    setPair("verb", state.verb);
    setPair("noun", state.noun);
    ["r1", "r2", "r3"].forEach((reg) => setRegister(reg, state[reg]));
  }

  let entry = null;      // "verb" | "noun" while keying digits
  let buffer = "";
  let busy = false;
  let clockTimer = null;

  function stopClock() {
    clearInterval(clockTimer);
    clockTimer = null;
  }

  async function computerActivity(ms) {
    setLamp("comp-acty", true);
    await wait(ms);
    setLamp("comp-acty", false);
  }

  // V35, as written in the Apollo 11 CM software (Comanche 055, VBTSTLTS): one pass turns on these lamps,
  // every digit to 8, the three plus signs, and the VERB/NOUN flash. After 5 seconds (SHOLTS, octal 764 cs)
  // it turns the caution and status lamps off, stops the flash and redisplays the program number.
  // STBY, RESTART and COMP ACTY are not part of it; ALT and VEL exist only on the LM DSKY.
  const TEST_LAMPS = ["uplink-acty", "temp", "key-rel", "opr-err", "no-att", "gimbal-lock", "tracker", "prog"];
  const TEST_MS = 5000;
  let lampTestTimer = null;
  let lampTestDone = null;

  function lampTest() {
    stopClock();
    TEST_LAMPS.forEach((name) => setLamp(name, true));
    ["prog", "verb", "noun"].forEach((reg) => setPair(reg, "88"));
    ["r1", "r2", "r3"].forEach((reg) => setRegister(reg, "+88888"));
    if (!reduceMotion) dsky.classList.add("vn-flash");
    return new Promise((resolve) => {
      lampTestDone = resolve;
      lampTestTimer = setTimeout(endLampTest, TEST_MS);
    });
  }

  // Also called early when a visitor presses anything: here the test can be cut short.
  function endLampTest() {
    if (!lampTestTimer) return;
    clearTimeout(lampTestTimer);
    lampTestTimer = null;
    TEST_LAMPS.forEach((name) => setLamp(name, false));
    dsky.classList.remove("vn-flash");
    setPair("prog", "00");
    render(shown);
    lampTestDone?.();
    lampTestDone = null;
  }

  function startClock() {
    stopClock();
    const tick = () => {
      const now = new Date();
      const pad = (n) => "+" + String(n).padStart(5, "0");
      setRegister("r1", pad(now.getHours()));
      setRegister("r2", pad(now.getMinutes()));
      setRegister("r3", pad(now.getSeconds() * 100));   // the real V16 N36 shows seconds in hundredths
    };
    tick();
    clockTimer = setInterval(tick, 1000);
    setVerbNoun("Verb 16 (monitor) · Noun 36 (clock)");
    setRegisterLabels(["Hours, local time", "Minutes", "Seconds, in hundredths"], "Verb 16 (monitor), noun 36 (clock)");
  }

  function showPanel(noun, { focus = false, updateHash = true } = {}) {
    const panel = panelByNoun.get(noun);
    if (!panel) return false;
    panels.forEach((element) => { element.hidden = element !== panel; });
    links.forEach((link) => {
      if (link.dataset.noun === noun) link.setAttribute("aria-current", "true");
      else link.removeAttribute("aria-current");
    });
    shown = { verb: "06", noun, r1: panel.dataset.r1, r2: panel.dataset.r2, r3: panel.dataset.r3 };
    render(shown);
    const code = `Verb 06 (display) · Noun ${noun} (${panel.dataset.label})`;
    setVerbNoun(code);
    setRegisterLabels([panel.dataset.l1, panel.dataset.l2, panel.dataset.l3], code.replace(" · ", ", "));
    if (updateHash) history.replaceState(null, "", "#" + panel.id);
    if (focus) {
      panel.focus({ preventScroll: true });
      // Let the readout register first, then bring the section into view if it starts below the fold.
      if (panel.getBoundingClientRect().top > window.innerHeight - 160) {
        setTimeout(() => panel.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "start" }), reduceMotion ? 0 : 450);
      }
    }
    return true;
  }

  async function execute(verb, noun) {
    busy = true;
    stopClock();
    await computerActivity(verb === "06" ? 650 : 300);
    busy = false;   // released before the lamp test so any key can still cut it short
    if (verb === "35") lampTest();
    else if (verb === "16" && noun === "36") startClock();
    else if (!(verb === "06" && showPanel(noun, { focus: true }))) setLamp("opr-err", true);
  }

  function flash(key) {
    const button = dsky.querySelector(`.key[data-key="${key}"]`);
    if (!button) return;
    button.classList.add("pressed");
    setTimeout(() => button.classList.remove("pressed"), reduceMotion ? 0 : 110);
  }

  function press(key) {
    if (lampTestTimer) endLampTest();
    if (busy) return;
    flash(key);
    if (/^[0-9]$/.test(key)) {
      if (!entry || buffer.length >= 2) { setLamp("opr-err", true); return; }
      buffer += key;
      setPair(entry, buffer);
    } else if (key === "VERB" || key === "NOUN") {
      entry = key.toLowerCase();
      buffer = "";
      setPair(entry, "");
    } else if (key === "CLR") {
      if (entry) { buffer = ""; setPair(entry, ""); }
    } else if (key === "RSET") {
      setLamp("opr-err", false);
    } else if (key === "ENTR") {
      const verb = digitsText("verb");
      const noun = digitsText("noun");
      entry = null;
      buffer = "";
      execute(verb, noun);
    }
    // PRO, KEY REL, +, - have no effect here, as on the real DSKY with nothing awaiting them.
  }

  function digitsText(reg) {
    return digitsOf(reg).map((element) => {
      const match = [...element.classList].find((name) => /^d[0-9]$/.test(name));
      return match ? match[1] : "";
    }).join("");
  }

  async function keyIn(noun) {
    if (lampTestTimer) endLampTest();
    if (busy) return;
    setLamp("opr-err", false);
    for (const key of ["VERB", "0", "6", "NOUN", noun[0], noun[1], "ENTR"]) {
      press(key);
      await wait(120);
    }
  }

  dsky.querySelectorAll(".key").forEach((button) => {
    button.disabled = false;
    button.addEventListener("click", () => press(button.dataset.key));
  });
  links.forEach((link) => link.addEventListener("click", (event) => {
    event.preventDefault();
    keyIn(link.dataset.noun);
  }));

  // On every load: the V35 lamp test, then the section named in the URL (or About).
  const fromHash = panels.find((panel) => "#" + panel.id === window.location.hash);
  showPanel((fromHash || panels[0]).dataset.noun, { updateHash: Boolean(fromHash) });
  lampTest();
})();
