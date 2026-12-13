// Checks `views`: old figures (yawOffset, or neither) play exactly as before, and a figure
// with views draws the one asked for
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { figureFrame, viewYaw } from "../src/index.js";

// Recorded from origin/main's code, before `views` existed
const before = JSON.parse(readFileSync(new URL("./fixtures/views-before.json", import.meta.url)));
const P = (x) => ({ head: [100, 40, 0], sh: [100, 60, 0], hip: [100, 110, 0], kn: [90 + x, 150, 0], an: [95, 192, 0] });
const base = { path: [P(0), P(10), P(20)], loop: 6 };

test("figures with yawOffset, or neither, give the same frames as before", () => {
  for (const [name, fig] of Object.entries(before.figures)) {
    for (const { t, now, frame } of before.frames[name]) {
      assert.deepEqual(figureFrame(fig, t, now), frame, `${name} at ${t} ms`);
      // Asking for a view makes no difference when there are no views
      assert.deepEqual(figureFrame(fig, t, now, 0), frame);
      assert.deepEqual(figureFrame(fig, t, now, 1), frame);
    }
  }
});

test("a figure with views draws each view with its own yaw", () => {
  const fig = { ...base, views: [0.1, 1.2] };
  const sway = figureFrame(base, 1000, 500).yaw.lower - viewYaw;
  assert.ok(Math.abs(figureFrame(fig, 1000, 500, 0).yaw.lower - (viewYaw + sway + 0.1)) < 1e-12);
  assert.ok(Math.abs(figureFrame(fig, 1000, 500, 1).yaw.lower - (viewYaw + sway + 1.2)) < 1e-12);
  // The pose is the same from every view
  assert.deepEqual(figureFrame(fig, 1000, 500, 0).pose, figureFrame(fig, 1000, 500, 1).pose);
});

test("the default view is 0", () => {
  const fig = { ...base, views: [0.1, 1.2] };
  assert.deepEqual(figureFrame(fig, 1000, 500), figureFrame(fig, 1000, 500, 0));
});

test("an index past the end, or not a valid index, falls back to the first view", () => {
  const fig = { ...base, views: [0.1, 1.2] };
  const first = figureFrame(fig, 1000, 500, 0);
  for (const v of [2, 3, 99, -1, 0.5, NaN, "1", null]) {
    assert.deepEqual(figureFrame(fig, 1000, 500, v), first, String(v));
  }
});

test("views replaces yawOffset when both are present", () => {
  const both = { ...base, views: [0.3], yawOffset: 0.9 };
  assert.deepEqual(figureFrame(both, 1000, 500), figureFrame({ ...base, views: [0.3] }, 1000, 500));
});

test("a single view of 0 draws the same as a figure with neither", () => {
  assert.deepEqual(figureFrame({ ...base, views: [0] }, 1000, 500), figureFrame(base, 1000, 500));
});
