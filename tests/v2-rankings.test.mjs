import { test } from "node:test";
import assert from "node:assert/strict";
import { standings, bestUpdate, localGames } from "../v2/rankings.js";

test("V2 displays tied ranks and keeps an existing personal best", () => {
  const entries = [
    { name: "Kim", value: 42 },
    { name: "Jo", value: 35 },
  ];
  const { rows, own } = standings(entries, "  JO ", 24);
  assert.equal(rows.length, 2);
  assert.equal(own.value, 35);
  assert.equal(own.rank, 2);
  assert.deepEqual(
    standings(entries, "Alex", 42).rows.map((row) => row.rank),
    [1, 1, 3],
  );
});

test("daily and overall bests advance independently", () => {
  const first = bestUpdate(null, 50, "2026-10-21", 1);
  const repeat = bestUpdate(first, 30, "2026-10-21", 2);
  assert.equal(repeat.dailyBestValue, 50);
  assert(!("value" in repeat));
  const tomorrow = bestUpdate(first, 25, "2026-10-22", 3);
  assert.equal(tomorrow.dailyBestValue, 25);
  assert(!("value" in tomorrow));
  const improved = bestUpdate(first, 60, "2026-10-22", 4);
  assert.equal(improved.previousBestValue, 50);
  assert.equal(improved.value, 60);
});

test("local leaderboards isolate games and never persist a demo", () => {
  const store = new Map();
  const original = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: {
      getItem: (k) => store.get(k),
      setItem: (k, v) => store.set(k, v),
      removeItem: (k) => store.delete(k),
    },
  });
  try {
    const entry = { game: "pong", name: "Kim", value: 8 };
    localGames.record({ ...entry, demo: true });
    assert.equal(store.size, 0);
    localGames.record(entry);
    assert.equal(
      localGames.record({ ...entry, game: "flappy", name: "Jo" }).rows.length,
      1,
    );
    assert.equal(
      localGames.record({ ...entry, name: "Jo", value: 3 }).own.rank,
      2,
    );
    assert.equal(localGames.record({ ...entry, value: 5 }).own.value, 8);
    assert(!localGames.isRecord("pong", 8));
    assert(localGames.isRecord("pong", 9));
    assert(!localGames.isRecord("pong", 0));
    assert(!localGames.isRecord("pong", 7));
    assert.deepEqual(
      localGames.rows("pong").map((row) => row.value),
      [8, 3],
    );
  } finally {
    if (original) Object.defineProperty(globalThis, "localStorage", original);
    else delete globalThis.localStorage;
  }
});
