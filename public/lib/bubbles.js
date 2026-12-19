// 気泡の動き（押す・くっつく・分裂・端で消える）。画面（DOM）には依存しない。
// 座標はすべて画面のピクセル、時間はミリ秒。

export const DEFAULTS = Object.freeze({
  /** 指の当たり判定の半径 */
  fingerR: 22,
  /** これより速くなぞると分裂する（px/ms） */
  splitSpeed: 2.2,
  /** これより小さい気泡は分裂しない */
  splitMinR: 14,
  /** 分裂・誕生直後に、くっついたり再分裂したりしない時間 */
  immuneMs: 450,
  /** 中心どうしの距離が (r1 + r2) × この値以下になったらくっつく（1 なら縁が触れた瞬間） */
  mergeOverlap: 1,
  /** 指が触れている気泡を、指の位置へ寄せる割合（1区間ごと）。寄せられた気泡どうしが合体する */
  gather: 0.12,
  /** 中心が端からこの割合（半径に対して）より外へ出たら消える */
  escapeRatio: 0.5,
});

/** シード付きの乱数（テストで結果を固定するため） */
export function createRng(seed = 1) {
  let a = seed >>> 0;
  return function rng() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** min〜max の整数をランダムに返す */
export function randomInt(rng, min, max) {
  return min + Math.floor(rng() * (max - min + 1));
}

/** 新しいゲームを作る。気泡は 5〜10 個、端から離れ、重ならない位置に置く */
export function createGame({
  width,
  height,
  rng = Math.random,
  count = randomInt(rng, 5, 10),
  minR = 14,
  maxR = 30,
  margin = 28,
} = {}) {
  const bubbles = [];
  let nextId = 1;
  for (let i = 0; i < count; i++) {
    let placed = null;
    for (let attempt = 0; attempt < 200 && !placed; attempt++) {
      // 狭い画面で置けないときは、少しずつ小さくする
      const shrink = 1 - Math.min(0.5, attempt / 400);
      const r = (minR + rng() * (maxR - minR)) * shrink;
      const pad = r + margin;
      if (width < pad * 2 || height < pad * 2) continue;
      const x = pad + rng() * (width - pad * 2);
      const y = pad + rng() * (height - pad * 2);
      const clear = bubbles.every((b) => Math.hypot(b.x - x, b.y - y) > b.r + r + 12);
      if (clear) placed = { id: nextId++, x, y, r };
    }
    if (placed) bubbles.push(placed);
  }
  return { width, height, bubbles, nextId };
}

/** 点 (px, py) から線分 (x0, y0)-(x1, y1) までの距離 */
export function distanceToSegment(px, py, x0, y0, x1, y1) {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const len2 = dx * dx + dy * dy;
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((px - x0) * dx + (py - y0) * dy) / len2));
  return Math.hypot(px - (x0 + t * dx), py - (y0 + t * dy));
}

/** 指の速さ（px/ms）をなめらかにして返す */
export function strokeSpeed(prevSpeed, distance, dt, smoothing = 0.5) {
  if (!(dt > 0) || !Number.isFinite(distance)) return prevSpeed;
  return prevSpeed * (1 - smoothing) + (distance / dt) * smoothing;
}

function isImmune(b, now, immuneMs) {
  return b.bornAt !== undefined && now - b.bornAt < immuneMs;
}

/**
 * 気泡を小さく分ける。面積の合計は変えない。
 * 小さすぎる気泡は分けずにそのまま返す。
 */
export function splitBubble(bubble, { angle = 0, now = 0, nextId = 1, splitMinR = DEFAULTS.splitMinR } = {}) {
  if (bubble.r < splitMinR) return { pieces: [bubble], nextId };
  const n = bubble.r >= 24 ? 3 : 2;
  const r = bubble.r / Math.sqrt(n);
  // 隣どうしが重ならない距離に並べる
  const d = (r * 1.08) / Math.sin(Math.PI / n);
  const base = angle + Math.PI / 2; // なぞった向きに対して横へ広がる
  const pieces = [];
  let id = nextId;
  for (let i = 0; i < n; i++) {
    const a = base + (i * 2 * Math.PI) / n;
    pieces.push({ id: id++, x: bubble.x + Math.cos(a) * d, y: bubble.y + Math.sin(a) * d, r, bornAt: now });
  }
  return { pieces, nextId: id };
}

/** 2つの気泡をくっつける。面積を足し、位置は面積で重み付けする。大きい方の id を残す */
export function mergePair(a, b) {
  const wa = a.r * a.r;
  const wb = b.r * b.r;
  const keep = wa >= wb ? a : b;
  return {
    id: keep.id,
    x: (a.x * wa + b.x * wb) / (wa + wb),
    y: (a.y * wa + b.y * wb) / (wa + wb),
    r: Math.sqrt(wa + wb),
  };
}

/** 重なっている気泡を、重なりがなくなるまでくっつける */
export function mergeBubbles(bubbles, { now = 0, immuneMs = DEFAULTS.immuneMs, mergeOverlap = DEFAULTS.mergeOverlap } = {}) {
  let list = bubbles.slice();
  const merges = [];
  let found = true;
  while (found) {
    found = false;
    outer: for (let i = 0; i < list.length; i++) {
      const a = list[i];
      if (isImmune(a, now, immuneMs)) continue;
      for (let j = i + 1; j < list.length; j++) {
        const b = list[j];
        if (isImmune(b, now, immuneMs)) continue;
        if (Math.hypot(a.x - b.x, a.y - b.y) <= (a.r + b.r) * mergeOverlap) {
          const merged = mergePair(a, b);
          merges.push({ into: merged, removedId: merged.id === a.id ? b.id : a.id });
          list = list.filter((_, k) => k !== i && k !== j);
          list.push(merged);
          found = true;
          break outer;
        }
      }
    }
  }
  return { bubbles: list, merges };
}

/** 画面の端から押し出されたか */
export function hasEscaped(b, width, height, escapeRatio = DEFAULTS.escapeRatio) {
  const edge = b.r * escapeRatio;
  return b.x <= edge || b.y <= edge || b.x >= width - edge || b.y >= height - edge;
}

/**
 * 指でなぞった1区間を反映する。
 * stroke: { x0, y0, x1, y1, speed（px/ms）, now }
 * 戻り値: { game, events }。events は { type: "pop" | "merge" | "split", ... } の配列
 */
export function applyStroke(game, stroke, options = {}) {
  const o = { ...DEFAULTS, ...options };
  const { x0, y0, x1, y1, speed = 0, now = 0 } = stroke;
  const dx = x1 - x0;
  const dy = y1 - y0;
  const angle = Math.atan2(dy, dx);
  const events = [];
  let nextId = game.nextId;
  let moved = [];

  // 1. 押す（速すぎたら分裂）
  for (const b of game.bubbles) {
    const touched = distanceToSegment(b.x, b.y, x0, y0, x1, y1) <= b.r + o.fingerR;
    if (!touched) {
      moved.push(b);
      continue;
    }
    if (speed >= o.splitSpeed && b.r >= o.splitMinR && !isImmune(b, now, o.immuneMs)) {
      const result = splitBubble(b, { angle, now, nextId, splitMinR: o.splitMinR });
      nextId = result.nextId;
      events.push({ type: "split", fromId: b.id, pieces: result.pieces });
      for (const p of result.pieces) moved.push({ ...p, x: p.x + dx, y: p.y + dy });
    } else {
      // なぞった分だけ動かし、指の位置へ少し寄せる（ヘラで集めるように）。
      // 分裂した直後の気泡は寄せない（すぐに元へ戻らないように）
      const pull = isImmune(b, now, o.immuneMs) ? 0 : o.gather;
      const x = b.x + dx;
      const y = b.y + dy;
      moved.push({ ...b, x: x + (x1 - x) * pull, y: y + (y1 - y) * pull });
    }
  }

  // 2. くっつく
  const merged = mergeBubbles(moved, { now, immuneMs: o.immuneMs, mergeOverlap: o.mergeOverlap });
  for (const m of merged.merges) events.push({ type: "merge", ...m });
  moved = merged.bubbles;

  // 3. 端で消える
  const remaining = [];
  for (const b of moved) {
    if (hasEscaped(b, game.width, game.height, o.escapeRatio)) {
      events.push({
        type: "pop",
        bubble: b,
        at: {
          x: Math.max(0, Math.min(game.width, b.x)),
          y: Math.max(0, Math.min(game.height, b.y)),
        },
      });
    } else {
      remaining.push(b);
    }
  }

  return { game: { ...game, bubbles: remaining, nextId }, events };
}

/** 画面の大きさが変わったら、位置を比率で合わせる */
export function resizeGame(game, width, height) {
  if (!(game.width > 0) || !(game.height > 0)) return { ...game, width, height };
  const sx = width / game.width;
  const sy = height / game.height;
  return { ...game, width, height, bubbles: game.bubbles.map((b) => ({ ...b, x: b.x * sx, y: b.y * sy })) };
}

/** すべての気泡を押し出したか */
export function isCleared(game) {
  return game.bubbles.length === 0;
}

/** かかった時間の表示（例: 42.3秒、1分05.2秒） */
export function formatTime(ms) {
  const tenths = Math.max(0, Math.floor((Number.isFinite(ms) ? ms : 0) / 100));
  const min = Math.floor(tenths / 600);
  const sec = (tenths % 600) / 10;
  if (min === 0) return `${sec.toFixed(1)}秒`;
  return `${min}分${sec.toFixed(1).padStart(4, "0")}秒`;
}

/** クリア時のほめ言葉。速いほど大げさにほめる */
export function praise(ms) {
  const s = ms / 1000;
  if (s < 20) return { title: "神の手！！", message: "職人も弟子入りを志願する、完璧な貼りっぷり。" };
  if (s < 45) return { title: "完璧な貼りっぷり！", message: "気泡ひとつ残さない、見事な仕上がりです。" };
  if (s < 90) return { title: "お見事！", message: "新品同様のピカピカ画面。誰かに自慢していいレベル。" };
  return { title: "根気の勝利！", message: "最後まで諦めないその心、フィルムにもしっかり伝わりました。" };
}
