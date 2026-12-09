// One body for every exercise. The exercise data says which way each bone points, and this
// sets how long it is. The lengths are in the same units as the exercise files, and they
// follow Heel Kicks, which is the reference body.
export const character = {
  torso: 50,         // top of the spine to the hip
  shoulderHalf: 12,  // from the spine to each shoulder point
  upperArm: 30,
  forearm: 22,
  hand: 10,
  thigh: 36.5,
  shin: 32,
  headAbove: 18,     // from the shoulders to the centre of the head
  headMark: 10,      // from the centre of the head to the head mark
};

const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const scale = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const unit = (a) => {
  const n = len(a);
  return n < 1e-6 ? [0, 0, 0] : scale(a, 1 / n);
};

// The point `length` away from `outFrom`, in the direction that the data goes from
// `dataFrom` to `dataTo`.
const place = (outFrom, dataFrom, dataTo, length) =>
  add(outFrom, scale(unit(sub(dataTo, dataFrom)), length));

// Some joints are written as [x, y] with no depth. A missing depth counts as 0.
const to3d = (pose) => Object.fromEntries(
  Object.entries(pose).map(([name, [x, y, z]]) => [name, [x, y, z || 0]]));

// The joints that can touch the floor. Matching the lowest of them to the data keeps the
// contacts where the exercise puts them, whether that's feet, hands or a lying back.
const contacts = ["hip", "an", "an2", "wr", "wr2", "ha", "ha2"];
const lowest = (pose) => Math.max(-Infinity, ...contacts.filter((n) => pose[n]).map((n) => pose[n][1]));

// Retarget one pose. Joints the character doesn't need are left out.
export function retarget(input, { ground = true } = {}) {
  const c = character;
  const pose = to3d(input);
  if (!pose.hip || !pose.sh) return pose;
  const out = { hip: [...pose.hip] };

  const spine = len(sub(pose.sh, pose.hip));
  const k = c.torso / spine;
  out.sh = place(out.hip, pose.hip, pose.sh, c.torso);
  if (pose.sc) out.sc = add(out.hip, scale(sub(pose.sc, pose.hip), k));

  const side = pose.sh1 && pose.sh2 ? unit(sub(pose.sh1, pose.sh2)) : [0, 0, 1];
  out.sh1 = add(out.sh, scale(side, c.shoulderHalf));
  out.sh2 = add(out.sh, scale(side, -c.shoulderHalf));

  const arm = (shoulder, el, wr, ha) => {
    if (!pose[el]) return;
    out[el] = place(out[shoulder], pose[shoulder] || pose.sh, pose[el], c.upperArm);
    if (pose[wr]) {
      out[wr] = place(out[el], pose[el], pose[wr], c.forearm);
      if (pose[ha]) out[ha] = place(out[wr], pose[wr], pose[ha], c.hand);
    } else if (pose[ha]) {
      out[ha] = place(out[el], pose[el], pose[ha], c.forearm);
    }
  };
  arm("sh1", "el", "wr", "ha");
  arm("sh2", "el2", "wr2", "ha2");

  const leg = (kn, an) => {
    if (!pose[kn]) return;
    out[kn] = place(out.hip, pose.hip, pose[kn], c.thigh);
    if (pose[an]) out[an] = place(out[kn], pose[kn], pose[an], c.shin);
  };
  leg("kn", "an");
  leg("kn2", "an2");

  if (pose.head) {
    out.head = place(out.sh, pose.sh, pose.head, c.headAbove);
    out.nk = [...out.sh];
    if (pose.hm) out.hm = place(out.head, pose.head, pose.hm, c.headMark);
  }

  const shift = ground ? lowest(pose) - lowest(out) : 0;
  if (Number.isFinite(shift) && shift !== 0) {
    for (const key in out) out[key] = [out[key][0], out[key][1] + shift, out[key][2]];
  }
  return out;
}
