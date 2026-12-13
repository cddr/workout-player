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
