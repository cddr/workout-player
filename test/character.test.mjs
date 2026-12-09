// Retargets a standing pose onto the one character body and checks the result
import { test } from "node:test";
import assert from "node:assert/strict";
import { character, retarget } from "../src/index.js";

const TOL = 1e-6;

const standing = {
  head: [100, 40, 0],
  sh: [100, 62, 0],
  sh1: [100, 62, 12],
  sh2: [100, 62, -12],
  hip: [100, 120, 0],
  el: [106, 90, 12],
  ha: [110, 114, 12],
  el2: [106, 90, -12],
  ha2: [110, 114, -12],
  kn: [100, 156, 8],
  an: [100, 192, 8],
  kn2: [100, 156, -8],
  an2: [100, 192, -8],
};

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const unit = (a) => a.map((v) => v / len(a));
const dist = (a, b) => len(sub(a, b));

function assertNear(actual, expected, message) {
  assert.ok(Math.abs(actual - expected) < TOL, `${message}: ${actual} is not ${expected}`);
}

function assertSameDirection(out, from, to, inputFrom, inputTo) {
  const want = unit(sub(inputTo, inputFrom));
  const got = unit(sub(out[to], out[from]));
  for (let i = 0; i < 3; i++) assertNear(got[i], want[i], `${from}->${to} component ${i}`);
}

test("each bone has the character's length", () => {
  const out = retarget(standing);
  assertNear(dist(out.sh, out.hip), character.torso, "hip->sh");
  assertNear(dist(out.el, out.sh1), character.upperArm, "sh1->el");
  assertNear(dist(out.ha, out.el), character.forearm, "el->ha");
  assertNear(dist(out.el2, out.sh2), character.upperArm, "sh2->el2");
  assertNear(dist(out.ha2, out.el2), character.forearm, "el2->ha2");
  assertNear(dist(out.kn, out.hip), character.thigh, "hip->kn");
  assertNear(dist(out.an, out.kn), character.shin, "kn->an");
  assertNear(dist(out.head, out.sh), character.headAbove, "sh->head");
});

test("with a wrist, the forearm runs to the wrist and the hand to the hand", () => {
  const pose = { ...standing, wr: [108, 104, 12], ha: [110, 114, 12] };
  const out = retarget(pose);
  assertNear(dist(out.wr, out.el), character.forearm, "el->wr");
  assertNear(dist(out.ha, out.wr), character.hand, "wr->ha");
});

test("each bone keeps the direction it has in the input", () => {
  const out = retarget(standing);
  assertSameDirection(out, "hip", "sh", standing.hip, standing.sh);
  assertSameDirection(out, "sh1", "el", standing.sh1, standing.el);
  assertSameDirection(out, "el", "ha", standing.el, standing.ha);
  assertSameDirection(out, "hip", "kn", standing.hip, standing.kn);
  assertSameDirection(out, "kn", "an", standing.kn, standing.an);
  assertSameDirection(out, "sh", "head", standing.sh, standing.head);
});

test("the lowest contact keeps its height after retargeting", () => {
  const contacts = ["hip", "an", "an2", "wr", "wr2", "ha", "ha2"];
  const lowest = (pose) => Math.max(...contacts.filter((n) => pose[n]).map((n) => pose[n][1]));
  const out = retarget(standing);
  assertNear(lowest(out), lowest(standing), "lowest contact y");
});

test("with ground off, the hip stays where it is and nothing is shifted", () => {
  const out = retarget(standing, { ground: false });
  assert.deepEqual(out.hip, [100, 120, 0]);
  assertNear(out.sh[1], 120 - character.torso, "sh y with ground off");
  const grounded = retarget(standing);
  const shift = grounded.hip[1] - out.hip[1];
  assertNear(grounded.an[1] - out.an[1], shift, "an shifted by the same amount as the hip");
});

test("a joint written as [x, y] with no depth gets z = 0", () => {
  const flat = Object.fromEntries(
    Object.entries(standing).map(([name, [x, y]]) => [name, [x, y]]));
  const out = retarget(flat);
  for (const [name, p] of Object.entries(out)) {
    assert.equal(p.length, 3, `${name} has three coordinates`);
    assert.equal(p[2], 0, `${name} has z = 0`);
  }
});

test("a pose without hip or sh comes back unchanged, with joints made 3D", () => {
  const pose = { head: [100, 40], kn: [100, 156, 8] };
  assert.deepEqual(retarget(pose), { head: [100, 40, 0], kn: [100, 156, 8] });
});
