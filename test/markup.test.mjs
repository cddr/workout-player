// Checks the drawn markup: old figures (no toes) must render exactly as they always did
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { figureFrame, figureMarkup } from "../src/index.js";

const before = JSON.parse(readFileSync(new URL("./fixtures/markup-before.json", import.meta.url)));

const markupAt = (figure, t, now) => {
  const f = figureFrame(figure, t, now);
  return figureMarkup(f.pose, f.yaw);
};

// Markup recorded from the code before toes existed: an a/b figure, an a/b figure with
// `turn`, and a five-pose path
test("figures without toes give the same markup as before", () => {
  for (const [name, { figure, samples }] of Object.entries(before)) {
    for (const { t, now, markup } of samples) {
      assert.equal(markupAt(figure, t, now), markup, `${name} at ${t} ms`);
    }
  }
});

const pose = (extra = {}) => ({
  head: [100, 40, 0], sh: [100, 60, 0], hip: [100, 110, 0],
  kn: [90, 150, 0], an: [95, 192, 0], kn2: [112, 150, 0], an2: [108, 192, 0], ...extra,
});
const polylines = (markup) => [...markup.matchAll(/<polyline points="([^"]*)"/g)].map((m) => m[1]);

test("toes extend the leg to hip, knee, ankle, toes", () => {
  const bare = polylines(figureMarkup(pose(), 0));
  const withToes = polylines(figureMarkup(pose({ to: [105, 192, 0], to2: [120, 192, 0] }), 0));
  assert.ok(bare.includes("100,110 90,150 95,192"));
  assert.ok(bare.includes("100,110 112,150 108,192"));
  assert.ok(withToes.includes("100,110 90,150 95,192 105,192"));
  assert.ok(withToes.includes("100,110 112,150 108,192 120,192"));
  assert.equal(withToes.length, bare.length, "no extra lines, the legs are longer");
});

test("one toe alone only extends its own leg", () => {
  const lines = polylines(figureMarkup(pose({ to2: [120, 192, 0] }), 0));
  assert.ok(lines.includes("100,110 90,150 95,192"));
  assert.ok(lines.includes("100,110 112,150 108,192 120,192"));
});

test("turn leaves the toes with the lower body", () => {
  const p = pose({ to: [105, 192, 0], to2: [120, 192, 0] });
  const turned = figureMarkup(p, { upper: 1, lower: 0.25 });
  const plain = figureMarkup(p, { upper: 0.25, lower: 0.25 });
  const legs = (m) => polylines(m).filter((l) => l.startsWith("100,110 ") && l.split(" ").length === 4);
  assert.equal(legs(turned).length, 2);
  assert.deepEqual(legs(turned), legs(plain));
});

test("toes in every pose of a path are interpolated", () => {
  const path = [0, 10, 20].map((x) => pose({ to: [105 + x, 192, 0] }));
  for (const t of [0, 400, 1800, 3000]) {
    const f = figureFrame({ path }, t, 0);
    assert.ok(f.pose.to.every(Number.isFinite), `to at ${t} ms`);
  }
});
