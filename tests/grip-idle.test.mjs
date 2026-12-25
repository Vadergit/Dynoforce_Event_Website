import test from "node:test";
import assert from "node:assert/strict";
import { watchGripIdle } from "../android-shell/grip-idle.mjs";

const minutes = 60_000;
function setup(t) {
  t.mock.timers.enable({apis:["setTimeout"]});
  const screen = new EventTarget();
  const off = t.mock.fn(async () => {});
  const grip = watchGripIdle(screen, off);
  return {screen, grip, tick: ms => t.mock.timers.tick(ms), count: () => off.mock.callCount()};
}

test("15 minutes from the last tablet interaction, ignoring idle BLE packets", t => {
  const {screen, grip, tick, count} = setup(t);
  tick(14 * minutes);
  screen.dispatchEvent(new Event("pointerdown"));
  tick(14 * minutes);
  for (const value of [0, 0.1, -0.2, 0.35]) grip.sample(value);
  tick(minutes - 1);
  assert.equal(count(), 0);
  tick(1);
  assert.equal(count(), 1);
  grip.dispose();
  screen.dispatchEvent(new Event("input"));
  tick(20 * minutes);
  assert.equal(count(), 1);
});

test("push, release and pull restart the clock, a constant reading does not", t => {
  const {grip, tick, count} = setup(t);
  for (const value of [-4, 0, 6]) {
    tick(14 * minutes);
    grip.sample(value);
  }
  tick(14 * minutes);
  grip.sample(6);
  assert.equal(count(), 0);
  tick(minutes);
  assert.equal(count(), 1);
  tick(minutes);
  assert.equal(count(), 2);
  grip.dispose();
});

test("disconnect cancels the old deadline", t => {
  const {grip, tick, count} = setup(t);
  tick(14 * minutes);
  grip.dispose();
  tick(2 * minutes);
  assert.equal(count(), 0);
});
