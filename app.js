"use strict";

const $ = selector => document.querySelector(selector);
const names = { shutter: "Shutter speed", aperture: "Aperture", iso: "ISO" };
const dials = {};
const compensation = $("#compensation");
const hint = $("#hint");
const defaultHint = hint.textContent;
const choices = $("#choices");
const profile = $("#profile");
const widest = $("#widest");
const lens = $("#lens");
const reference = $("#reference");

// The sample photo's EXIF gives us a known exposure for the demo.
const sampleEV = ev100(6.3, 1 / 250, 198);
let sceneEV = sampleEV;
let locks = {};
let solution;
let hintTimer;

function format(key, value) {
  if (key === "iso") return String(value);
  if (key === "aperture") return `f/${value}`;
  if (value > 0.5 || value === 0.4) return `${value}″`;
  return `1/${Math.round(1 / value)}`;
}

function updateHint() {
  let text = defaultHint;
  if (Math.abs(solution.delta) > roundingLimit) {
    const direction = solution.delta > 0 ? "Overexposed" : "Underexposed";
    const advice = Object.keys(locks).length ? "Try releasing a lock." : "Outside the available range.";
    text = `${direction} by ${Math.abs(solution.delta).toFixed(1)} EV. ${advice}`;
  } else if (solution.shutter > 1 / 60) {
    text = "Slow shutter. Steady the camera or use a tripod.";
  }
  hint.classList.toggle("warning", text !== defaultHint);
  if (hint.textContent !== text) hint.textContent = text;
}

function updateSettings() {
  const target = sceneEV - compensation.valueAsNumber / 3;
  solution = recommend(target, locks, profiles[profile.value], Number(widest.value));
  const count = Object.keys(locks).length;
  $("#mode").textContent = count ? `${count} locked` : "Auto";
  for (const [key, dial] of Object.entries(dials)) {
    const locked = key in locks;
    const index = stops[key].indexOf(solution[key]);
    if (dial.index === index && dial.locked === locked) continue;
    dial.index = index;
    dial.locked = locked;
    dial.root.classList.toggle("locked", locked);
    dial.lock.setAttribute("aria-pressed", locked);
    dial.lock.title = `${locked ? "Unlock" : "Lock"} ${names[key]}`;
    dial.lock.setAttribute("aria-label", dial.lock.title);
    dial.icon.setAttribute("href", locked ? "#locked-icon" : "#unlocked-icon");
    dial.wheel.setAttribute("aria-valuenow", index);
    dial.wheel.setAttribute("aria-valuetext", `${format(key, solution[key])}, ${locked ? "locked" : "auto"}`);
    dial.rows.forEach((row, i) => {
      const value = stops[key][index + i - 3];
      row.textContent = value === undefined ? "" : format(key, value);
      row.classList.toggle("long", row.textContent.length >= 6);
    });
  }
  if (!hintTimer) updateHint();
}

function canLock(key) {
  if (key in locks || Object.keys(locks).length < 2) return true;
  hint.textContent = "One setting must stay on auto. Release a lock first.";
  hint.classList.add("warning");
  clearTimeout(hintTimer);
  hintTimer = setTimeout(() => {
    hintTimer = null;
    updateHint();
  }, 2600);
  return false;
}

function setLock(key, value) {
  if (value === undefined) delete locks[key];
  else if (canLock(key)) locks[key] = value;
  else return;
  clearTimeout(hintTimer);
  hintTimer = null;
  updateSettings();
}

function pickValue(key) {
  if (!canLock(key)) return;
  $("#choices-title").textContent = names[key];
  const values = $("#values");
  values.replaceChildren();
  for (const value of stops[key]) {
    const button = document.createElement("button");
    button.textContent = format(key, value);
    button.setAttribute("aria-pressed", value === solution[key]);
    button.onclick = () => {
      setLock(key, value);
      choices.close();
    };
    values.append(button);
  }
  choices.showModal();
  values.querySelector('[aria-pressed="true"]').focus();
}

function createDial(key) {
  const root = $("#dial").content.firstElementChild.cloneNode(true);
  const lock = root.querySelector(".lock");
  const wheel = root.querySelector(".wheel");
  const strip = root.querySelector(".strip");
  const last = stops[key].length - 1;
  const rows = [];
  for (let offset = -3; offset <= 3; offset++) {
    const row = document.createElement("span");
    row.classList.toggle("selected", offset === 0);
    row.classList.toggle("distant", Math.abs(offset) > 1);
    strip.append(row);
    rows.push(row);
  }
  const dial = { root, lock, icon: lock.querySelector("use"), wheel, rows };
  dials[key] = dial;
  lock.querySelector("span").textContent = key === "shutter" ? "Shutter" : names[key];
  lock.onclick = () => setLock(key, key in locks ? undefined : solution[key]);
  wheel.setAttribute("aria-label", names[key]);
  wheel.setAttribute("aria-valuemax", last);
  $("#dials").append(root);

  function move(index) {
    if (index !== dial.index && index >= 0 && index <= last) setLock(key, stops[key][index]);
  }

  let drag;
  let dragged = false;
  wheel.onpointerdown = event => {
    if (!event.isPrimary || event.button !== 0) return;
    dragged = false;
    drag = { id: event.pointerId, y: event.clientY, index: dial.index, step: rows[3].getBoundingClientRect().height };
    wheel.setPointerCapture(event.pointerId);
  };
  wheel.onpointermove = event => {
    if (event.pointerId !== drag?.id) return;
    const dy = drag.y - event.clientY;
    if (!dragged && Math.abs(dy) < 5) return;
    dragged = true;
    if (!canLock(key)) return;
    const position = Math.max(0, Math.min(last, drag.index + dy / drag.step));
    move(Math.round(position));
    strip.style.setProperty("--drag", `${(dial.index - position) * drag.step}px`);
  };
  wheel.onlostpointercapture = () => {
    drag = null;
    strip.style.removeProperty("--drag");
  };
  wheel.onclick = event => {
    if (dragged) return;
    const rect = rows[3].getBoundingClientRect();
    const offset = event.detail ? Math.round((event.clientY - rect.top) / rect.height - 0.5) : 0;
    if (offset === 0) pickValue(key);
    else move(dial.index + offset);
  };
  let lastScroll = -Infinity;
  wheel.addEventListener("wheel", event => {
    if (event.ctrlKey || !event.deltaY) return;
    event.preventDefault();
    if (event.timeStamp - lastScroll < 65) return;
    lastScroll = event.timeStamp;
    move(dial.index + Math.sign(event.deltaY));
  }, { passive: false });
  wheel.onkeydown = event => {
    const to = {
      ArrowUp: dial.index - 1, ArrowDown: dial.index + 1,
      PageUp: dial.index - 3, PageDown: dial.index + 3, Home: 0, End: last,
    };
    if (event.key === "Enter" || event.key === " ") pickValue(key);
    else if (event.key in to) move(Math.max(0, Math.min(last, to[event.key])));
    else return;
    event.preventDefault();
  };
}

for (const key of Object.keys(names)) createDial(key);
for (const n of stops.aperture.filter(n => n <= 8)) widest.add(new Option(`f/${n}`, n));
widest.value = "1.8";
for (const n of [1.4, 1.5, 1.6, 1.7, 1.8, 1.9, 2, 2.2, 2.4, 2.5, 2.8, 3.5, 4]) {
  lens.add(new Option(`f/${n}`, n));
}
lens.value = "1.8";
profile.onchange = widest.onchange = updateSettings;

for (let step = -18; step <= 18; step++) {
  const tick = document.createElement("i");
  if (step % 6 === 0) tick.dataset.label = `${step > 0 ? "+" : ""}${step / 6}`;
  $("#ticks").append(tick);
}

function updateCompensation() {
  const step = compensation.valueAsNumber;
  const text = `${step > 0 ? "+" : ""}${(step / 3).toFixed(1)} EV`;
  $("#zero").textContent = text;
  compensation.setAttribute("aria-valuetext", text);
  $("#needle").style.left = `${(step + 9) / 18 * 100}%`;
  $("#ticks .current")?.classList.remove("current");
  $("#ticks").children[18 + 2 * step].classList.add("current");
  $("#decrease").disabled = step === -9;
  $("#increase").disabled = step === 9;
  updateSettings();
}

compensation.oninput = updateCompensation;
$("#decrease").onclick = () => { compensation.stepDown(); updateCompensation(); };
$("#increase").onclick = () => { compensation.stepUp(); updateCompensation(); };
$("#zero").onclick = () => { compensation.value = 0; updateCompensation(); };
$("#reset").onclick = () => {
  locks = {};
  clearTimeout(hintTimer);
  hintTimer = null;
  compensation.value = 0;
  updateCompensation();
};

const sample = $("#sample");
const video = $("#video");
const viewfinder = $("#viewfinder");
const reticle = $("#reticle");
const canvas = document.createElement("canvas");
const pixels = canvas.getContext("2d", { willReadFrequently: true });
const graph = $("#histogram").getContext("2d");
const camera = $("#camera");
const hold = $("#hold");
const flip = $("#flip");
let metering = "center";
let point = { x: 0.5, y: 0.5 };
let state = "demo";
let cameraSettings = {};
let timer;
let request = 0;
let filteredEV = sampleEV;

function notify(text) {
  $("#notice span").textContent = text;
  $("#notice").hidden = false;
}

function drawHistogram(bins) {
  const { width, height } = graph.canvas;
  graph.clearRect(0, 0, width, height);
  const max = Math.max(...bins);
  graph.fillStyle = "rgba(255, 255, 255, 0.8)";
  bins.forEach((count, i) => {
    const bar = Math.sqrt(count / max) * (height - 8);
    graph.fillRect(i * 3, height - 6 - bar, 3, bar);
  });
  graph.fillRect(0, height - 6, width, 2);
  for (let x = 1; x < width; x += 48) graph.fillRect(x, height - 4, 2, 4);
}

function measure(immediate = false) {
  const live = state === "live" || state === "held";
  const source = live ? video : sample;
  const sw = live ? video.videoWidth : sample.naturalWidth;
  const sh = live ? video.videoHeight : sample.naturalHeight;
  if (!sw || !sh || (live && video.readyState < 2)) return;

  // Meter the same crop that object-fit: cover shows in the viewfinder.
  const ratio = viewfinder.clientWidth / viewfinder.clientHeight;
  const w = Math.max(1, Math.round(160 * Math.min(1, ratio)));
  const h = Math.max(1, Math.round(160 * Math.min(1, 1 / ratio)));
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  const scale = Math.max(w / sw, h / sh);
  pixels.drawImage(source, (w - sw * scale) / 2, (h - sh * scale) / 2, sw * scale, sh * scale);
  let frame;
  try {
    frame = analyzeFrame(pixels.getImageData(0, 0, w, h), point);
  } catch (error) {
    if (error.name !== "SecurityError") throw error;
    canvas.width = w;
    notify("The browser blocked frame analysis. Open Lightmeter over HTTPS or localhost.");
    return;
  }
  drawHistogram(frame.histogram);

  if (state === "live") cameraSettings = video.srcObject.getVideoTracks()[0].getSettings();
  const { iso, exposureTime } = cameraSettings;
  const hasExposure = live && iso > 0 && exposureTime > 0;
  $("#reference-settings").hidden = hasExposure;
  $("#lens-settings").hidden = !hasExposure;
  const light = Math.max(0.0001, frame[metering]);
  let ev;
  if (!live) {
    ev = sampleEV + Math.log2(light / Math.max(0.0001, frame.center));
  } else {
    const basis = hasExposure ? `f/${lens.value}` : reference.selectedOptions[0].text.split(" · ")[0];
    const caption = `Estimated · ${basis}`;
    if ($("#estimate").textContent !== caption) $("#estimate").textContent = caption;
    // MediaTrackSettings.exposureTime is in units of 100 microseconds.
    const base = hasExposure
      ? ev100(Number(lens.value), exposureTime / 10000, iso)
      : Number(reference.value);
    ev = base + Math.log2(light / 0.18);
  }
  filteredEV = immediate ? ev : 0.7 * filteredEV + 0.3 * ev;
  if (!immediate && Math.abs(filteredEV - sceneEV) < 0.12) return;
  sceneEV = filteredEV;
  $("#ev").textContent = sceneEV.toFixed(1);
  updateSettings();
}

function setMetering(mode, position = { x: 0.5, y: 0.5 }) {
  metering = mode;
  point = position;
  for (const button of document.querySelectorAll("[data-meter]")) {
    button.setAttribute("aria-pressed", button.dataset.meter === mode);
  }
  reticle.toggleAttribute("hidden", mode === "average");
  reticle.classList.toggle("spot", mode === "spot");
  reticle.style.left = `${point.x * 100}%`;
  reticle.style.top = `${point.y * 100}%`;
  measure(true);
}

for (const button of document.querySelectorAll("[data-meter]")) {
  button.onclick = () => setMetering(button.dataset.meter);
}
$("#target").onclick = event => {
  const rect = viewfinder.getBoundingClientRect();
  const clamp = value => Math.max(0.075, Math.min(0.925, value));
  setMetering("spot", event.detail ? {
    x: clamp((event.clientX - rect.left) / rect.width),
    y: clamp((event.clientY - rect.top) / rect.height),
  } : undefined);
};
for (const name of ["grid", "histogram"]) {
  const button = $(`#toggle-${name}`);
  const layer = $(`#${name}`);
  button.onclick = () => {
    layer.hidden = !layer.hidden;
    button.setAttribute("aria-pressed", !layer.hidden);
  };
}
reference.onchange = lens.onchange = () => measure(true);

function showSource(next) {
  state = next;
  const active = state === "live" || state === "held";
  const held = state === "held";
  viewfinder.classList.toggle("live", active);
  viewfinder.classList.toggle("held", held);
  $("#source").textContent = { demo: "Demo", starting: "Opening…", live: "Live", held: "Paused" }[state];
  $("#estimate").hidden = !active;
  camera.classList.toggle("running", state !== "demo");
  $("#camera use").setAttribute("href", state === "demo" ? "#camera-icon" : "#stop-icon");
  $("#camera span").textContent = active ? "Stop camera" : state === "starting" ? "Cancel" : "Start camera";
  flip.hidden = !active || !cameraSettings.facingMode;
  hold.hidden = !active;
  hold.title = held ? "Resume meter" : "Pause meter";
  hold.setAttribute("aria-label", hold.title);
  $("#hold use").setAttribute("href", held ? "#play-icon" : "#pause-icon");
}

function releaseCamera() {
  clearInterval(timer);
  video.pause();
  video.srcObject?.getTracks().forEach(track => track.stop());
  video.srcObject = null;
  cameraSettings = {};
}

function stopCamera() {
  request++;
  releaseCamera();
  showSource("demo");
  measure(true);
}

async function startCamera(facing = "environment", onUnavailable = notify) {
  if (!window.isSecureContext) {
    onUnavailable("Camera access requires a secure connection. Open this page over HTTPS on your phone.");
    return;
  }
  if (!navigator.mediaDevices?.getUserMedia) {
    onUnavailable("This browser does not support camera access. Try Safari or Chrome.");
    return;
  }

  const switching = state === "live" || state === "held";
  const id = ++request;
  releaseCamera();
  $("#notice").hidden = true;
  showSource("starting");
  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { facingMode: { ideal: facing }, width: { ideal: 1280 }, height: { ideal: 960 } },
    });
    if (id !== request) {
      stream.getTracks().forEach(track => track.stop());
      return;
    }
    video.srcObject = stream;
    const track = stream.getVideoTracks()[0];
    track.onended = () => {
      if (id !== request) return;
      stopCamera();
      notify("The camera disconnected. Start it again to resume metering.");
    };
    await video.play();
    if (id !== request) return;
    cameraSettings = track.getSettings();
  } catch (error) {
    if (id !== request) return;
    stopCamera();
    const messages = {
      NotAllowedError: "Camera access is blocked. Allow it in your browser’s site settings, then try again.",
      NotFoundError: "No camera was found. Connect a camera or open this page on your phone.",
      NotReadableError: "The camera is unavailable. Close other apps using it and try again.",
    };
    onUnavailable(messages[error.name] || `Could not start the camera: ${error.message}`);
    return;
  }
  showSource("live");
  if (switching && cameraSettings.facingMode !== facing) notify("No other camera is available.");
  measure(true);
  timer = setInterval(() => {
    if (state === "live" && !document.hidden) measure();
  }, 200);
}

function autoStartCamera() {
  return startCamera("environment", message => console.warn(`Using the demo photo. ${message}`));
}

camera.onclick = () => state === "demo" ? startCamera() : stopCamera();
flip.onclick = () => startCamera(cameraSettings.facingMode === "user" ? "environment" : "user");
hold.onclick = async () => {
  if (state === "live") {
    video.pause();
    showSource("held");
  } else if (state === "held") {
    const id = request;
    try {
      await video.play();
      if (id === request) showSource("live");
    } catch (error) {
      if (id === request) notify(`Could not resume the camera: ${error.message}`);
    }
  }
};
window.addEventListener("pagehide", event => {
  if (event.persisted && state !== "demo") {
    window.addEventListener("pageshow", autoStartCamera, { once: true });
  }
  stopCamera();
});
$("#notice button").onclick = () => { $("#notice").hidden = true; };
for (const button of document.querySelectorAll("[data-open]")) {
  button.onclick = () => $(`#${button.dataset.open}`).showModal();
}
for (const button of document.querySelectorAll(".close")) {
  button.onclick = () => button.closest("dialog").close();
}

$("#ev").textContent = sampleEV.toFixed(1);
updateCompensation();
sample.onload = () => measure(true);
sample.onerror = () => notify("The sample photo could not load. Start the camera for a live reading.");
sample.src = sampleImage;
new ResizeObserver(() => measure(true)).observe(viewfinder);
autoStartCamera();
