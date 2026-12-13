// Checks the figure timing, including that figures without `loop` play as they always did
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { figureFrame } from "../src/index.js";

const before = JSON.parse(readFileSync(new URL("./fixtures/figure-before.json", import.meta.url)));
const P = (x) => ({ head: [100, 40, 0], sh: [100, 60, 0], hip: [100, 110, 0], kn: [90 + x, 150, 0], an: [95, 192, 0] });

// Frames recorded from the code before `loop` existed
test("figures without loop give the same frames as before", () => {
  for (const name of ["ab", "path"]) {
    for (const { t, now, frame } of before.frames[name]) {
      assert.deepEqual(figureFrame(before[name], t, now), frame, `${name} at ${t} ms`);
    }
  }
});

test("a loop that isn't a positive finite number is ignored", () => {
  for (const loop of [0, -3, NaN, Infinity, "4", null, undefined, {}]) {
    for (const name of ["ab", "path"]) {
      const fig = { ...before[name], loop };
      for (const { t, now, frame } of before.frames[name]) {
        assert.deepEqual(figureFrame(fig, t, now), frame, `${name}, loop ${String(loop)}`);
      }
    }
  }
});

test("a path's poses are spread evenly over loop", () => {
  const path = [P(0), P(10), P(20), P(30)];
  const fig = { path, loop: 8 };
  // Each pose is reached every loop / 4 = 2 seconds
  path.forEach((pose, k) => {
    const { pose: got } = figureFrame(fig, k * 2000, 0);
    assert.deepEqual(got.kn, pose.kn);
  });
  // And the loop repeats after 8 seconds
  assert.deepEqual(figureFrame(fig, 8000 + 1234, 0).pose, figureFrame(fig, 1234, 0).pose);
});

test("an a/b cycle takes loop seconds", () => {
  const fig = { a: P(0), b: P(40), loop: 5 };
  const at = (ms) => figureFrame(fig, ms, 0).pose.kn[0];
  assert.equal(at(0), 90);
  assert.ok(Math.abs(at(2500) - 130) < 1e-9, "b is reached halfway");
  assert.ok(Math.abs(at(5000) - 90) < 1e-9, "back at a after loop seconds");
  assert.ok(at(1250) > 90 && at(1250) < 130);
});

test("loop of 2.4 matches the old a/b timing, and 1.2 x poses matches the old path timing", () => {
  const ab = { ...before.ab, loop: 2.4 };
  const path = { ...before.path, loop: 1.2 * before.path.path.length };
  for (const { t, now, frame } of before.frames.ab) assert.deepEqual(figureFrame(ab, t, now), frame);
  for (const { t, now, frame } of before.frames.path) assert.deepEqual(figureFrame(path, t, now), frame);
});

test("a negative elapsed time wraps like one past the end, so it can't throw", () => {
  const path = [P(0), P(10), P(20), P(30)];
  const figs = [{ path }, { path, loop: 8 }, { a: P(0), b: P(10) }, { a: P(0), b: P(10), loop: 2.4 }];
  for (const fig of figs) {
    // Poses last 1.2 seconds each without a loop, and an a/b figure has two of them
    const n = fig.path ? path.length : 2;
    const period = fig.loop ? fig.loop * 1000 : n * 1200;
    for (const t of [-1, -250, -1200, -1234, -99999]) {
      const want = figureFrame(fig, ((t % period) + period) % period, 5);
      // Rounded, because the two times divide to slightly different floating-point steps
      const round = (f) => JSON.parse(JSON.stringify(f), (k, v) => (typeof v === "number" ? Math.round(v * 1e6) / 1e6 : v));
      assert.deepEqual(round(figureFrame(fig, t, 5)), round(want), `t = ${t}`);
    }
  }
  assert.doesNotThrow(() => figureFrame({ a: P(0), b: P(10) }, -1e-20, 0));
  assert.doesNotThrow(() => figureFrame({ a: P(0), b: P(10) }, -Number.MIN_VALUE, 0));
});
