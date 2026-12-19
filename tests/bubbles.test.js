// 気泡の動き（public/lib/bubbles.js）のテスト。
import { describe, expect, it } from "vitest";
import {
  DEFAULTS,
  applyStroke,
  createGame,
  createRng,
  distanceToSegment,
  formatTime,
  hasEscaped,
  isCleared,
  mergeBubbles,
  mergePair,
  praise,
  resizeGame,
  splitBubble,
  strokeSpeed,
} from "../public/lib/bubbles.js";

const area = (list) => list.reduce((sum, b) => sum + Math.PI * b.r * b.r, 0);
const game = (bubbles, width = 400, height = 800) => ({
  width,
  height,
  bubbles,
  nextId: Math.max(0, ...bubbles.map((b) => b.id)) + 1,
});

describe("createGame", () => {
  it("気泡を 5〜10 個、端から離して重ならないように置く", () => {
    for (let seed = 1; seed <= 50; seed++) {
      const g = createGame({ width: 360, height: 640, rng: createRng(seed) });
      expect(g.bubbles.length).toBeGreaterThanOrEqual(5);
      expect(g.bubbles.length).toBeLessThanOrEqual(10);
      for (const b of g.bubbles) {
        expect(hasEscaped(b, g.width, g.height)).toBe(false);
        expect(b.x - b.r).toBeGreaterThan(0);
        expect(b.x + b.r).toBeLessThan(360);
      }
      const { merges } = mergeBubbles(g.bubbles);
      expect(merges).toEqual([]);
      const ids = new Set(g.bubbles.map((b) => b.id));
      expect(ids.size).toBe(g.bubbles.length);
    }
  });

  it("同じシードなら同じ配置になる", () => {
    const a = createGame({ width: 360, height: 640, rng: createRng(7) });
    const b = createGame({ width: 360, height: 640, rng: createRng(7) });
    expect(a).toEqual(b);
  });

  it("個数を指定できる", () => {
    expect(createGame({ width: 400, height: 800, rng: createRng(3), count: 6 }).bubbles).toHaveLength(6);
  });
});

describe("distanceToSegment", () => {
  it("線分までの最短距離を返す", () => {
    expect(distanceToSegment(5, 3, 0, 0, 10, 0)).toBe(3);
    expect(distanceToSegment(-4, 3, 0, 0, 10, 0)).toBe(5);
    expect(distanceToSegment(3, 4, 0, 0, 0, 0)).toBe(5);
  });
});

describe("strokeSpeed", () => {
  it("距離÷時間をなめらかにする", () => {
    expect(strokeSpeed(0, 10, 5, 1)).toBe(2);
    expect(strokeSpeed(1, 10, 5, 0.5)).toBe(1.5);
  });

  it("時間が 0 以下なら前の速さのまま", () => {
    expect(strokeSpeed(1.2, 10, 0)).toBe(1.2);
    expect(strokeSpeed(1.2, 10, -3)).toBe(1.2);
  });
});

describe("押す", () => {
  it("指が触れた気泡は、なぞった方向へ同じだけ動く", () => {
    const g = game([{ id: 1, x: 200, y: 400, r: 20 }]);
    const { game: next, events } = applyStroke(g, { x0: 180, y0: 400, x1: 190, y1: 395, speed: 0.5 }, { gather: 0 });
    expect(next.bubbles[0]).toMatchObject({ id: 1, x: 210, y: 395, r: 20 });
    expect(events).toEqual([]);
  });

  it("触れていない気泡は動かない", () => {
    const g = game([{ id: 1, x: 200, y: 400, r: 20 }]);
    const { game: next } = applyStroke(g, { x0: 50, y0: 100, x1: 60, y1: 100, speed: 0.5 });
    expect(next.bubbles[0]).toMatchObject({ x: 200, y: 400 });
  });

  it("触れた気泡は指の位置へ少し寄せられる", () => {
    const g = game([{ id: 1, x: 200, y: 400, r: 20 }]);
    const { game: next } = applyStroke(g, { x0: 180, y0: 400, x1: 190, y1: 400, speed: 0.5 }, { gather: 0.5 });
    // 10 動いて 210、指（190）との差の半分だけ寄って 200
    expect(next.bubbles[0].x).toBeCloseTo(200, 5);
  });

  it("元のゲームの状態を書き換えない", () => {
    const g = game([{ id: 1, x: 200, y: 400, r: 20 }]);
    applyStroke(g, { x0: 190, y0: 400, x1: 200, y1: 400, speed: 0.5 });
    expect(g.bubbles[0].x).toBe(200);
  });
});

describe("端で消える", () => {
  it("端まで押し出すと pop して消える", () => {
    const g = game([{ id: 1, x: 30, y: 400, r: 20 }]);
    const { game: next, events } = applyStroke(g, { x0: 50, y0: 400, x1: 30, y1: 400, speed: 0.5 }, { gather: 0 });
    expect(next.bubbles).toEqual([]);
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ type: "pop", bubble: { id: 1 }, at: { x: 10, y: 400 } });
  });

  it("どの辺でも消える", () => {
    expect(hasEscaped({ x: 200, y: 5, r: 20 }, 400, 800)).toBe(true);
    expect(hasEscaped({ x: 395, y: 400, r: 20 }, 400, 800)).toBe(true);
    expect(hasEscaped({ x: 200, y: 795, r: 20 }, 400, 800)).toBe(true);
    expect(hasEscaped({ x: 200, y: 400, r: 20 }, 400, 800)).toBe(false);
  });

  it("画面の外まで出ても pop の位置は画面内に収める", () => {
    const g = game([{ id: 1, x: 390, y: 400, r: 10 }]);
    const { events } = applyStroke(g, { x0: 380, y0: 400, x1: 420, y1: 400, speed: 0.5 });
    expect(events[0].at).toEqual({ x: 400, y: 400 });
  });

  it("全部消えたらクリア", () => {
    const g = game([{ id: 1, x: 30, y: 400, r: 20 }]);
    expect(isCleared(g)).toBe(false);
    const { game: next } = applyStroke(g, { x0: 50, y0: 400, x1: 20, y1: 400, speed: 0.5 });
    expect(isCleared(next)).toBe(true);
  });
});

describe("くっつく", () => {
  it("押した気泡がほかの気泡にぶつかると、1つの大きな気泡になる", () => {
    const g = game([
      { id: 1, x: 150, y: 400, r: 20 },
      { id: 2, x: 200, y: 400, r: 15 },
    ]);
    // 指を気泡1の左に置いて右へ押す（気泡2には触れない）
    const { game: next, events } = applyStroke(g, { x0: 120, y0: 400, x1: 150, y1: 400, speed: 0.5 }, { fingerR: 10 });
    expect(next.bubbles).toHaveLength(1);
    expect(next.bubbles[0].id).toBe(1);
    expect(next.bubbles[0].r).toBeCloseTo(25, 5);
    expect(area(next.bubbles)).toBeCloseTo(area(g.bubbles), 5);
    expect(events).toEqual([expect.objectContaining({ type: "merge", removedId: 2 })]);
  });

  it("縁が触れただけでも合体する", () => {
    const { bubbles } = mergeBubbles([
      { id: 1, x: 100, y: 100, r: 10 },
      { id: 2, x: 120, y: 100, r: 10 },
    ]);
    expect(bubbles).toHaveLength(1);
  });

  it("指で2つの気泡をまとめてなぞると、寄せ集められて合体する", () => {
    let g = game([
      { id: 1, x: 200, y: 380, r: 15 },
      { id: 2, x: 200, y: 425, r: 15 },
    ]);
    // 2つの間を右へゆっくりなぞる（両方に指が触れている）
    let merged = false;
    for (let x = 170; x < 260 && !merged; x += 5) {
      const res = applyStroke(g, { x0: x, y0: 402, x1: x + 5, y1: 402, speed: 0.3 });
      g = res.game;
      merged = res.events.some((e) => e.type === "merge");
    }
    expect(merged).toBe(true);
    expect(g.bubbles).toHaveLength(1);
    expect(g.bubbles[0].r).toBeCloseTo(Math.sqrt(450), 5);
  });

  it("面積で重み付けした位置になる", () => {
    const m = mergePair({ id: 1, x: 0, y: 0, r: 3 }, { id: 2, x: 10, y: 0, r: 4 });
    expect(m).toMatchObject({ id: 2, r: 5 });
    expect(m.x).toBeCloseTo(6.4, 5);
  });

  it("3つ重なっていれば全部くっつく", () => {
    const { bubbles, merges } = mergeBubbles([
      { id: 1, x: 100, y: 100, r: 10 },
      { id: 2, x: 110, y: 100, r: 10 },
      { id: 3, x: 120, y: 100, r: 10 },
    ]);
    expect(bubbles).toHaveLength(1);
    expect(merges).toHaveLength(2);
    expect(bubbles[0].r).toBeCloseTo(Math.sqrt(300), 5);
  });

  it("離れていればくっつかない", () => {
    const list = [
      { id: 1, x: 100, y: 100, r: 10 },
      { id: 2, x: 130, y: 100, r: 10 },
    ];
    expect(mergeBubbles(list).bubbles).toEqual(list);
  });

  it("分裂した直後の気泡はしばらくくっつかない", () => {
    const list = [
      { id: 1, x: 100, y: 100, r: 10, bornAt: 1000 },
      { id: 2, x: 105, y: 100, r: 10 },
    ];
    expect(mergeBubbles(list, { now: 1100 }).bubbles).toHaveLength(2);
    expect(mergeBubbles(list, { now: 1000 + DEFAULTS.immuneMs }).bubbles).toHaveLength(1);
  });
});

describe("分裂", () => {
  it("速くなぞると小さな気泡に分かれる（面積は変わらない）", () => {
    const g = game([{ id: 1, x: 200, y: 400, r: 20 }]);
    const { game: next, events } = applyStroke(g, { x0: 170, y0: 400, x1: 190, y1: 400, speed: 3, now: 5000 });
    expect(next.bubbles.length).toBeGreaterThanOrEqual(2);
    for (const b of next.bubbles) expect(b.r).toBeLessThan(20);
    expect(area(next.bubbles)).toBeCloseTo(area(g.bubbles), 5);
    expect(events[0]).toMatchObject({ type: "split", fromId: 1 });
    // 新しい id が振られ、次の id も進む
    const ids = next.bubbles.map((b) => b.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).not.toContain(1);
    expect(next.nextId).toBeGreaterThan(Math.max(...ids));
  });

  it("ゆっくりなら分裂しない", () => {
    const g = game([{ id: 1, x: 200, y: 400, r: 20 }]);
    const { game: next } = applyStroke(g, { x0: 170, y0: 400, x1: 190, y1: 400, speed: DEFAULTS.splitSpeed - 0.1 });
    expect(next.bubbles).toHaveLength(1);
  });

  it("小さい気泡は分裂しない", () => {
    const g = game([{ id: 1, x: 200, y: 400, r: DEFAULTS.splitMinR - 1 }]);
    const { game: next, events } = applyStroke(g, { x0: 180, y0: 400, x1: 190, y1: 400, speed: 5 });
    expect(next.bubbles).toHaveLength(1);
    expect(events).toEqual([]);
  });

  it("分裂した直後はすぐに再分裂しない", () => {
    const g = game([{ id: 1, x: 200, y: 400, r: 30 }]);
    const first = applyStroke(g, { x0: 190, y0: 400, x1: 195, y1: 400, speed: 3, now: 0 });
    const count = first.game.bubbles.length;
    const second = applyStroke(first.game, { x0: 195, y0: 400, x1: 200, y1: 400, speed: 3, now: 100 });
    expect(second.game.bubbles).toHaveLength(count);
  });

  it("分かれた気泡どうしは重ならず、大きい気泡は3つに分かれる", () => {
    const { pieces } = splitBubble({ id: 1, x: 0, y: 0, r: 30 }, { nextId: 10 });
    expect(pieces).toHaveLength(3);
    expect(pieces.map((p) => p.id)).toEqual([10, 11, 12]);
    for (let i = 0; i < pieces.length; i++) {
      for (let j = i + 1; j < pieces.length; j++) {
        const a = pieces[i];
        const b = pieces[j];
        expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(a.r + b.r);
      }
    }
  });
});

describe("resizeGame", () => {
  it("画面の大きさに合わせて位置を比率で動かす", () => {
    const g = game([{ id: 1, x: 100, y: 200, r: 10 }], 200, 400);
    const next = resizeGame(g, 400, 800);
    expect(next.bubbles[0]).toMatchObject({ x: 200, y: 400, r: 10 });
    expect(next).toMatchObject({ width: 400, height: 800 });
  });
});

describe("formatTime と praise", () => {
  it("時間を読みやすく表示する", () => {
    expect(formatTime(0)).toBe("0.0秒");
    expect(formatTime(42_345)).toBe("42.3秒");
    expect(formatTime(65_200)).toBe("1分05.2秒");
    expect(formatTime(Number.NaN)).toBe("0.0秒");
    expect(formatTime(-5)).toBe("0.0秒");
  });

  it("速いほど大げさにほめる", () => {
    expect(praise(15_000).title).toBe("神の手！！");
    expect(praise(30_000).title).toBe("完璧な貼りっぷり！");
    expect(praise(60_000).title).toBe("お見事！");
    expect(praise(120_000).title).toBe("根気の勝利！");
  });
});

describe("1プレイを最後まで遊べる", () => {
  it("気泡を順に左端へ押し出していくとクリアになる", () => {
    let g = createGame({ width: 360, height: 640, rng: createRng(42) });
    let now = 0;
    for (let guard = 0; guard < 50 && !isCleared(g); guard++) {
      const b = g.bubbles[0];
      // 気泡の右側から、左端の外まで少しずつゆっくり押す
      let x = b.x + b.r;
      while (x > -20) {
        const res = applyStroke(g, { x0: x, y0: b.y, x1: x - 8, y1: b.y, speed: 0.5, now: (now += 16) });
        g = res.game;
        x -= 8;
      }
    }
    expect(isCleared(g)).toBe(true);
  });
});
