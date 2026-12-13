// Checks that a path can have up to 96 poses: the schema allows it and the renderer plays it.
// There is no JSON Schema library in this repo, so this file has a small validator that
// covers only the keywords exercise.schema.json uses. It throws on any keyword it doesn't know,
// so a schema change that needs more can't pass silently.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { figureFrame, figureMarkup } from "../src/index.js";

const schema = JSON.parse(readFileSync(new URL("../schema/exercise.schema.json", import.meta.url)));

const known = new Set(["$schema", "$id", "title", "description", "$defs", "$ref", "type", "required",
  "properties", "additionalProperties", "items", "prefixItems", "minItems", "maxItems", "minimum",
  "maximum", "exclusiveMinimum", "if", "then", "else", "not", "anyOf", "enum"]);

function valid(s, v) {
  for (const k of Object.keys(s)) if (!known.has(k)) throw new Error(`validator doesn't know "${k}"`);
  if (s.$ref) {
    const target = s.$ref.replace("#/", "").split("/").reduce((o, k) => o[k], schema);
    if (!valid(target, v)) return false;
  }
  if (s.type) {
    const kind = Array.isArray(v) ? "array" : v === null ? "null" : typeof v;
    if (s.type === "integer" ? !Number.isInteger(v) : s.type !== kind) return false;
  }
  if (s.enum && !s.enum.includes(v)) return false;
  if (typeof v === "number") {
    if (s.minimum !== undefined && v < s.minimum) return false;
    if (s.maximum !== undefined && v > s.maximum) return false;
    if (s.exclusiveMinimum !== undefined && v <= s.exclusiveMinimum) return false;
  }
  if (Array.isArray(v)) {
    if (s.minItems !== undefined && v.length < s.minItems) return false;
    if (s.maxItems !== undefined && v.length > s.maxItems) return false;
    const prefix = s.prefixItems || [];
    if (!v.every((x, i) => (i < prefix.length ? valid(prefix[i], x) : !s.items || valid(s.items, x)))) return false;
  } else if (v && typeof v === "object") {
    if (!(s.required || []).every((k) => k in v)) return false;
    const props = s.properties || {};
    for (const [k, x] of Object.entries(v)) {
      if (k in props) { if (!valid(props[k], x)) return false; }
      else if (s.additionalProperties === false) return false;
    }
  }
  if (s.anyOf && !s.anyOf.some((c) => valid(c, v))) return false;
  if (s.not && valid(s.not, v)) return false;
  if (s.if) {
    const branch = valid(s.if, v) ? s.then : s.else;
    if (branch && !valid(branch, v)) return false;
  }
  return true;
}

const pose = (i) => ({
  head: [100, 40 + (i % 7), 0], sh: [100, 60, 5], hip: [100, 110, 0],
  kn: [90 + (i % 11), 150, 3], an: [95, 192, 0], to: [105, 192, 0],
  kn2: [112, 150, 0], an2: [108, 192, 0], to2: [120, 192, 0],
});
const makePath = (n) => ({ path: Array.from({ length: n }, (_, i) => pose(i)), loop: 12 });

test("the validator tells good figures from bad ones", () => {
  assert.ok(valid(schema.$defs.figure, { a: pose(0), b: pose(1) }));
  assert.ok(!valid(schema.$defs.figure, { a: pose(0), b: pose(1), path: [pose(0), pose(1)] }));
  assert.ok(!valid(schema.$defs.figure, { a: pose(0), b: { ...pose(1), zz: [1, 2] } }));
});

test("a 96-pose path passes the schema, and 2 poses too", () => {
  assert.ok(valid(schema.$defs.figure, makePath(96)));
  assert.ok(valid(schema.$defs.figure, makePath(2)));
});

test("a 97-pose path fails the schema", () => {
  assert.ok(!valid(schema.$defs.figure, makePath(97)));
});

test("toes are accepted by the schema, and unknown points still aren't", () => {
  assert.ok(valid(schema.$defs.pose, pose(0)));
  assert.ok(!valid(schema.$defs.pose, { ...pose(0), to3: [1, 2, 3] }));
});

test("a 96-pose path plays smoothly, with no NaN", () => {
  const fig = makePath(96);
  const step = (fig.loop * 1000) / 96;
  let last;
  for (const t of [0, 1, step * 0.5, step * 47.3, step * 95.99, fig.loop * 1000 - 1, fig.loop * 1000 + 5]) {
    const f = figureFrame(fig, t, 1234);
    const markup = figureMarkup(f.pose, f.yaw);
    assert.ok(!markup.includes("NaN"), `markup at ${t} ms`);
    for (const p of Object.values(f.pose)) assert.ok(p.every(Number.isFinite));
  }
  // Neighbouring frames are close, so there is no jump at a pose boundary
  for (let k = 0; k < 96; k++) {
    const a = figureFrame(fig, k * step - 1, 0).pose.kn[0];
    const b = figureFrame(fig, k * step + 1, 0).pose.kn[0];
    assert.ok(Math.abs(a - b) < 0.1, `no jump at pose ${k}`);
    last = b;
  }
  assert.ok(Number.isFinite(last));
});

test("the schema accepts views, and rejects ones that aren't numbers", () => {
  const fig = { path: makePath(4).path };
  assert.ok(valid(schema.$defs.figure, { ...fig, views: [0] }));
  assert.ok(valid(schema.$defs.figure, { ...fig, views: [0, 65] }));
  assert.ok(valid(schema.$defs.figure, { ...fig, views: [0, 65], yawOffset: 5 }));
  assert.ok(!valid(schema.$defs.figure, { ...fig, views: ["side"] }));
  assert.ok(!valid(schema.$defs.figure, { ...fig, views: [0, null] }));
  assert.ok(!valid(schema.$defs.figure, { ...fig, views: 65 }));
  assert.ok(!valid(schema.$defs.figure, { ...fig, views: [] }));
  assert.ok(!valid(schema.$defs.figure, { ...fig, views: [0, 1, 2, 3, 4] }));
});
