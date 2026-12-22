// Checks `scene` (equipment): old figures draw exactly as before, a box draws a polygon and a
// top-face polyline behind the body, the hull is right, and the schema checks the shape
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { figureFrame, figureMarkup, figureParts } from "../src/index.js";

// Recorded from origin/main's code, before `scene` existed
const before = JSON.parse(readFileSync(new URL("./fixtures/scene-before.json", import.meta.url)));

test("figures without a scene give the same markup as before", () => {
  for (const [name, { figure, samples }] of Object.entries(before)) {
    for (const { t, now, markup } of samples) {
      const f = figureFrame(figure, t, now);
      assert.equal("scene" in f, false, "no scene key without a scene");
      assert.equal(figureMarkup(f.pose, f.yaw), markup, `${name} at ${t} ms`);
      assert.equal(figureMarkup(f.pose, f.yaw, undefined), markup);
    }
  }
});

const pose = {
  head: [100, 40, 0], sh: [100, 60, 0], hip: [100, 110, 0],
  kn: [90, 150, 0], an: [95, 192, 0], kn2: [112, 150, 0], an2: [108, 192, 0],
};
// A box 40 wide, 20 high and 40 deep, standing on the floor under the figure
const box = (item = "step") => ({
  item, box: "deck",
  corners: [80, 120].flatMap((x) => [172, 192].flatMap((y) => [-20, 20].map((z) => [x, y, z]))),
});
const points = (s) => s.split(" ").map((p) => p.split(",").map(Number));

test("figureFrame passes the scene through, the same in every frame", () => {
  const fig = { a: pose, b: pose, scene: [box()] };
  assert.deepEqual(figureFrame(fig, 0, 0).scene, [box()]);
  assert.deepEqual(figureFrame(fig, 1700, 4000).scene, [box()]);
});

test("one box draws one polygon and one top-face polyline, after the floor and before the body", () => {
  const out = figureParts(pose, 0, [box()]);
  assert.equal(out.match(/<polygon /g).length, 1);
  assert.equal(out.match(/<polyline points="[^"]*" stroke-opacity="0.3" stroke-width="2"\/>/g).length, 1);
  const floor = out.indexOf('y1="192"');
  const poly = out.indexOf("<polygon");
  const top = out.indexOf('stroke-opacity="0.3" stroke-width="2"/>', poly + 1);
  const body = out.indexOf("<circle");
  assert.ok(floor >= 0 && floor < poly && poly < top && top < body);
  assert.ok(out.indexOf("<polyline", body) > top, "the body's lines come after");
  assert.match(out, /fill="currentColor" fill-opacity="0.08" stroke-opacity="0.3" stroke-width="2"/);
});

test("figureMarkup draws the scene too, and two boxes draw two", () => {
  const m = figureMarkup(pose, 0, [box("a"), box("b")]);
  assert.equal(m.match(/<polygon /g).length, 2);
});

test("the hull is right at known projections", () => {
  // Yaw 0: x stays, z is depth, so the outline is the 40 by 20 rectangle
  const flat = figureParts(pose, 0, [box()]).match(/<polygon points="([^"]*)"/)[1];
  assert.deepEqual(points(flat).map(String).sort(), ["120,172", "120,192", "80,172", "80,192"]);
  // A quarter turn: x' = 100 + z, so the outline runs from 80 to 120 again
  const quarter = points(figureParts(pose, Math.PI / 2, [box()]).match(/<polygon points="([^"]*)"/)[1]);
  assert.equal(quarter.length, 4);
  assert.deepEqual(quarter.map((p) => p[0]).sort((m, n) => m - n), [80, 80, 120, 120]);
  // An eighth of a turn: the corners reach 20 * (cos + sin) either side of x = 100
  const reach = 20 * Math.SQRT2;
  const mid = points(figureParts(pose, Math.PI / 4, [box()]).match(/<polygon points="([^"]*)"/)[1]);
  const xs = mid.map((p) => p[0]);
  assert.ok(Math.abs(Math.min(...xs) - (100 - reach)) < 0.01 && Math.abs(Math.max(...xs) - (100 + reach)) < 0.01);
});

test("the hull leaves out interior points and keeps a slanted outline", () => {
  // A hand-made shape: a slanted square (a parallelogram) with a point inside
  const corners = [[80, 150, 0], [120, 160, 0], [130, 190, 0], [90, 180, 0], [105, 170, 0], [105, 171, 0], [100, 172, 0], [104, 169, 0]];
  const out = figureParts(pose, 0, [{ item: "x", box: "y", corners }]);
  const hullPts = points(out.match(/<polygon points="([^"]*)"/)[1]).map(String).sort();
  assert.deepEqual(hullPts, ["120,160", "130,190", "80,150", "90,180"]);
});

test("the top face is the four highest corners, closed", () => {
  // Seen side on, the top face is a line, so it has two points and the closing one
  const out = figureParts(pose, 0, [box()]);
  const poly = points(out.match(/<polyline points="([^"]*)" stroke-opacity="0.3" stroke-width="2"\/>/)[1]);
  assert.deepEqual(poly, [[80, 172], [120, 172], [80, 172]]);
  // A tilted box has a proper top face: four corners and the closing one
  const tilted = { item: "x", box: "y", corners: [[80, 150, 0], [120, 160, 0], [130, 150, 0], [90, 140, 0], [80, 190, 0], [120, 190, 0], [130, 190, 0], [90, 190, 0]] };
  const t = points(figureParts(pose, 0, [tilted]).match(/<polyline points="([^"]*)" stroke-opacity="0.3" stroke-width="2"\/>/)[1]);
  assert.equal(t.length, 5);
  assert.deepEqual(t[0], t[4]);
  assert.ok(t.every((p) => p[1] <= 160));
});

test("the box turns with the lower body's yaw, not the upper", () => {
  const a = figureParts(pose, { upper: 0.9, lower: 0.2 }, [box()]);
  const b = figureParts(pose, { upper: -0.4, lower: 0.2 }, [box()]);
  assert.equal(a.match(/<polygon[^>]*>/)[0], b.match(/<polygon[^>]*>/)[0]);
});

// ---- schema ----
const schema = JSON.parse(readFileSync(new URL("../schema/exercise.schema.json", import.meta.url)));
const sb = schema.$defs.sceneBox;
const fig = schema.$defs.figure;
const kind = (v) => (Array.isArray(v) ? "array" : typeof v);
// Just enough of a validator for the scene's shape
function ok(s, v) {
  if (s.$ref) return ok(s.$ref.replace("#/", "").split("/").reduce((o, k) => o[k], schema), v);
  if (s.type && s.type !== kind(v)) return false;
  if (Array.isArray(v)) {
    if (v.length < (s.minItems ?? 0) || v.length > (s.maxItems ?? Infinity)) return false;
    return v.every((x) => !s.items || ok(s.items, x));
  }
  if (v && typeof v === "object") {
    if (!(s.required || []).every((k) => k in v)) return false;
    return Object.entries(v).every(([k, x]) => (k in s.properties ? ok(s.properties[k], x) : s.additionalProperties !== false));
  }
  return true;
}

test("the schema accepts a valid scene and rejects a malformed one", () => {
  assert.ok(ok(sb, box()));
  assert.ok(ok(fig.properties.scene, [box()]));
  assert.ok(!ok(sb, { ...box(), corners: box().corners.slice(0, 7) }), "seven corners");
  assert.ok(!ok(sb, { ...box(), corners: box().corners.map((c) => c.slice(0, 2)) }), "corners need z");
  assert.ok(!ok(sb, { item: "step", corners: box().corners }), "box is required");
  assert.ok(!ok(sb, { ...box(), extra: 1 }), "no other keys");
  assert.ok(!ok(sb, { ...box(), corners: box().corners.map(() => ["a", 1, 2]) }), "numbers only");
  assert.ok(!ok(fig.properties.scene, box()), "scene is a list");
});

test("scene is optional in a figure", () => {
  assert.ok(!(fig.required || []).includes("scene"));
  assert.ok(fig.properties.scene);
});
