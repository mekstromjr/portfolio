// The DSKY on Mission Control's FLIGHT console. Without this script it is a static readout with its keys disabled.
// Verb/noun entry follows the real Block II DSKY: VERB, two digits, NOUN, two digits, ENTR.
// Real codes kept: V35 (lamp test) and V16 N36 (clock). V06 N01 is this site's own: the homelab readout.
// Anything else lights OPR ERR, as the real one did; RSET clears it.
(() => {
  "use strict";
  const dsky = document.querySelector(".dsky");
  if (!dsky) return;
  document.documentElement.classList.add("js");

  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const legend = document.querySelector(".dsky-legend");
  const home = document.querySelector(".dsky-wrap").dataset;   // the V06 N01 readout, filled in at build time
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
  let shown = { verb: "06", noun: home.noun, r1: home.r1, r2: home.r2, r3: home.r3 };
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

  function showHome() {
    shown = { verb: "06", noun: home.noun, r1: home.r1, r2: home.r2, r3: home.r3 };
    render(shown);
    const code = `Verb 06 (display) · Noun ${home.noun} (${home.section})`;
    setVerbNoun(code);
    setRegisterLabels([home.l1, home.l2, home.l3], code.replace(" · Noun", ", noun"));
  }

  async function execute(verb, noun) {
    busy = true;
    stopClock();
    await computerActivity(verb === "06" ? 650 : 300);
    busy = false;   // released before the lamp test so any key can still cut it short
    if (verb === "35") lampTest();
    else if (verb === "16" && noun === "36") startClock();
    else if (verb === "06" && noun === home.noun) showHome();
    else setLamp("opr-err", true);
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

  dsky.querySelectorAll(".key").forEach((button) => {
    button.disabled = false;
    button.addEventListener("click", () => press(button.dataset.key));
  });

  // On every load: the V35 lamp test, then the homelab readout. In Mission Control the DSKY sits on the FLIGHT
  // console and runs the test again each time it is opened.
  lampTest();
  dsky.addEventListener("dsky:open", () => { if (!lampTestTimer) lampTest(); });
})();
