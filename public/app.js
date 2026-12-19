// 画面のつなぎ込み。気泡の動きは lib/bubbles.js に置いています。
import { applyStroke, createGame, formatTime, isCleared, praise, resizeGame, strokeSpeed } from "./lib/bubbles.js";

const screen = document.getElementById("screen");
const layer = document.getElementById("bubbles");
const remainingEl = document.getElementById("remaining");
const timerEl = document.getElementById("timer");
const hintEl = document.getElementById("hint");
const clearEl = document.getElementById("clear");
const clockEl = document.getElementById("clock");

let game;
let rect = screen.getBoundingClientRect();
let startedAt = null;
let finishedAt = null;
let dirty = true;
const elements = new Map(); // 気泡 id → 要素
const pointers = new Map(); // pointerId → { x, y, t, speed }

function newGame() {
  rect = screen.getBoundingClientRect();
  game = createGame({ width: rect.width, height: rect.height });
  for (const el of elements.values()) el.remove();
  elements.clear();
  pointers.clear();
  startedAt = null;
  finishedAt = null;
  clearEl.hidden = true;
  hintEl.classList.remove("is-hidden");
  timerEl.textContent = formatTime(0);
  dirty = true;
}

function bubbleElement(b, className = "") {
  let el = elements.get(b.id);
  if (!el) {
    el = document.createElement("div");
    el.className = `bubble ${className}`.trim();
    layer.append(el);
    elements.set(b.id, el);
  }
  return el;
}

function render() {
  const alive = new Set();
  for (const b of game.bubbles) {
    alive.add(b.id);
    const el = bubbleElement(b);
    const size = b.r * 2;
    el.style.width = `${size}px`;
    el.style.height = `${size}px`;
    el.style.transform = `translate(${b.x - b.r}px, ${b.y - b.r}px)`;
  }
  for (const [id, el] of elements) {
    if (!alive.has(id)) {
      el.remove();
      elements.delete(id);
    }
  }
  remainingEl.textContent = String(game.bubbles.length);
}

function flash(el, className) {
  el.classList.remove(className);
  void el.offsetWidth; // アニメーションをやり直す
  el.classList.add(className);
}

function showPop(at) {
  const pop = document.createElement("div");
  pop.className = "pop";
  pop.textContent = "ぷすっ";
  // 文字が画面からはみ出さないよう、少し内側に置く
  const x = Math.min(rect.width - 36, Math.max(36, at.x));
  const y = Math.min(rect.height - 24, Math.max(24, at.y));
  pop.style.left = `${x}px`;
  pop.style.top = `${y}px`;
  screen.append(pop);
  pop.addEventListener("animationend", () => pop.remove(), { once: true });
  setTimeout(() => pop.remove(), 1500);
  if (typeof navigator.vibrate === "function") navigator.vibrate(12);
}

function handleEvents(events) {
  for (const e of events) {
    if (e.type === "pop") {
      elements.get(e.bubble.id)?.remove();
      elements.delete(e.bubble.id);
      showPop(e.at);
    } else if (e.type === "merge") {
      // 中身の変更は render で反映。くっついた方を少し揺らす
      queueMicrotask(() => {
        const el = elements.get(e.into.id);
        if (el) flash(el, "is-merged");
      });
    } else if (e.type === "split") {
      elements.get(e.fromId)?.remove();
      elements.delete(e.fromId);
      for (const p of e.pieces) bubbleElement(p, "is-born");
    }
  }
}

function finish(now) {
  finishedAt = now;
  pointers.clear();
  const ms = finishedAt - (startedAt ?? finishedAt);
  const words = praise(ms);
  document.getElementById("clear-title").textContent = words.title;
  document.getElementById("clear-message").textContent = words.message;
  document.getElementById("clear-time").textContent = formatTime(ms);
  timerEl.textContent = formatTime(ms);
  setTimeout(() => {
    clearEl.hidden = false;
    document.getElementById("again").focus({ preventScroll: true });
  }, 450);
}

function point(e) {
  return { x: e.clientX - rect.left, y: e.clientY - rect.top };
}

screen.addEventListener("pointerdown", (e) => {
  if (finishedAt !== null) return;
  rect = screen.getBoundingClientRect();
  const p = point(e);
  pointers.set(e.pointerId, { ...p, t: e.timeStamp, speed: 0 });
  screen.setPointerCapture?.(e.pointerId);
  if (startedAt === null) startedAt = performance.now();
  hintEl.classList.add("is-hidden");
  e.preventDefault();
});

screen.addEventListener("pointermove", (e) => {
  const prev = pointers.get(e.pointerId);
  if (!prev || finishedAt !== null) return;
  const p = point(e);
  const dist = Math.hypot(p.x - prev.x, p.y - prev.y);
  if (dist < 0.5) return;
  const speed = strokeSpeed(prev.speed, dist, e.timeStamp - prev.t);
  const now = performance.now();
  const result = applyStroke(game, { x0: prev.x, y0: prev.y, x1: p.x, y1: p.y, speed, now });
  game = result.game;
  handleEvents(result.events);
  pointers.set(e.pointerId, { ...p, t: e.timeStamp, speed });
  dirty = true;
  if (isCleared(game)) finish(now);
  e.preventDefault();
});

function release(e) {
  pointers.delete(e.pointerId);
}
screen.addEventListener("pointerup", release);
screen.addEventListener("pointercancel", release);

// iOS Safari でのスクロール・ズーム・長押しメニューを止める（touch-action: none の念押し）
for (const type of ["touchstart", "touchmove"]) {
  screen.addEventListener(type, (e) => e.preventDefault(), { passive: false });
}
document.addEventListener("gesturestart", (e) => e.preventDefault());
screen.addEventListener("contextmenu", (e) => e.preventDefault());

document.getElementById("again").addEventListener("click", newGame);

window.addEventListener("resize", () => {
  rect = screen.getBoundingClientRect();
  game = resizeGame(game, rect.width, rect.height);
  dirty = true;
});

function updateClock() {
  const d = new Date();
  clockEl.textContent = `${d.getHours()}:${String(d.getMinutes()).padStart(2, "0")}`;
}

function frame(now) {
  if (dirty) {
    render();
    dirty = false;
  }
  if (startedAt !== null && finishedAt === null) timerEl.textContent = formatTime(now - startedAt);
  requestAnimationFrame(frame);
}

updateClock();
setInterval(updateClock, 15000);
newGame();
requestAnimationFrame(frame);
