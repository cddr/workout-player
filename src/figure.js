// The stick-figure renderer. It works out a pose at a moment in time and draws it as SVG
// markup. It has no DOM or audio dependencies, so it runs in a browser or in Node.

const figureCycleMs = 2400;
const figureStepMs = figureCycleMs / 2;

// How long each pose lasts. Without a usable `loop` it is the fixed 1.2 seconds, so old
// figures play exactly as they always have. A bad `loop` (not a positive finite number)
// is ignored, not an error, so a stored figure can never stop playing.
function stepMs(figure, n) {
  const loop = figure.loop;
  return typeof loop === "number" && Number.isFinite(loop) && loop > 0
    ? (loop * 1000) / n
    : figureStepMs;
}

export const viewYaw = 25 * Math.PI / 180;
const swayRad = 0.2;
const swayMs = 9000;

function currentYaw(now) {
  return viewYaw + swayRad * Math.sin((2 * Math.PI * now) / swayMs);
}

function catmullRom(p0, p1, p2, p3, u) {
  const u2 = u * u, u3 = u2 * u;
  return 0.5 * (2 * p1 + (-p0 + p2) * u
    + (2 * p0 - 5 * p1 + 4 * p2 - p3) * u2
    + (-p0 + 3 * p1 - 3 * p2 + p3) * u3);
}

function pathPose(poses, i, u) {
  const n = poses.length;
  const at = (k) => poses[((k % n) + n) % n];
  const pose = {};
  const joints = new Set(poses.flatMap((p) => Object.keys(p)));
  for (const j of joints) {
    const fallback = poses.find((p) => p[j])[j];
    const pts = [i - 1, i, i + 1, i + 2].map((k) => at(k)[j] || fallback);
    pose[j] = [0, 1, 2].map((c) => catmullRom(
      pts[0][c] || 0, pts[1][c] || 0, pts[2][c] || 0, pts[3][c] || 0, u));
  }
  return pose;
}

// The turn for the view being drawn. `views` (one yaw offset per view, the first the main
// view) replaces `yawOffset`, which stays readable for older figures. An index past the end,
// or one that isn't a whole number, falls back to the first view.
function viewOffset(figure, view) {
  const views = figure.views;
  if (Array.isArray(views) && views.length > 0) {
    const v = views[Number.isInteger(view) && view >= 0 && view < views.length ? view : 0];
    return typeof v === "number" && Number.isFinite(v) ? v : 0;
  }
  return figure.yawOffset || 0;
}

export function figureFrame(figure, elapsed, now, view = 0) {
  const poses = figure.path || [figure.a, figure.b];
  const turns = figure.turn || poses.map(() => 0);
  const n = poses.length;
  // Wrap a negative time the way a time past the end wraps. A first animation frame can be
  // stamped before the page's clock started, and an index of -1 would throw. Positive times
  // are left as they were, so old figures play exactly as before.
  let step = (elapsed / stepMs(figure, n)) % n;
  if (step < 0) step += n;
  if (!(step < n)) step = 0; // a tiny negative can round up to n
  const i = Math.floor(step);
  const j = (i + 1) % n;
  const base = currentYaw(now) + viewOffset(figure, view);
  // The scene (equipment) is the same in every frame. It is only added when the figure has
  // one, so a figure without equipment gives exactly the frames it always did.
  const extra = Array.isArray(figure.scene) ? { scene: figure.scene } : {};
  const yawFor = (turn) => ({ upper: base + turn, lower: base });
  if (figure.path) {
    const u = step - i;
    const at = (k) => turns[((k % n) + n) % n];
    const turn = catmullRom(at(i - 1), at(i), at(i + 1), at(i + 2), u);
    return {
      pose: pathPose(poses, i, u),
      yaw: yawFor(turn),
      ...extra,
    };
  }
  const t = 0.5 - 0.5 * Math.cos(Math.PI * (step - i));
  const turn = turns[i] + (turns[j] - turns[i]) * t;
  return {
    pose: lerpPose(poses[i], poses[j], t),
    yaw: yawFor(turn),
    ...extra,
  };
}

function lerpPose(a, b, t) {
  const pose = {};
  const joints = new Set([...Object.keys(a), ...Object.keys(b)]);
  for (const j of joints) {
    const pa = a[j] || b[j];
    const pb = b[j] || a[j];
    const [ax, ay, az = 0] = pa;
    const [bx, by, bz = 0] = pb;
    pose[j] = [ax + (bx - ax) * t, ay + (by - ay) * t, az + (bz - az) * t];
  }
  return pose;
}

const lowerBodyJoints = new Set(["hip", "kn", "an", "to", "kn2", "an2", "to2"]);

function projectPose(p, yaw) {
  const { upper, lower } = typeof yaw === "number" ? { upper: yaw, lower: yaw } : yaw;
  const points = {}, depth = {};
  for (const j in p) {
    const a = lowerBodyJoints.has(j) ? lower : upper;
    const c = Math.cos(a), s = Math.sin(a);
    const x = p[j][0] - 100;
    const z = p[j][2] || 0;
    points[j] = [100 + x * c + z * s, p[j][1]];
    depth[j] = z * c - x * s;
  }
  return { points, depth };
}

// The convex hull of 2D points (Andrew's monotone chain), in order round the shape.
function hull(pts) {
  const sorted = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const half = (list) => {
    const out = [];
    for (const pt of list) {
      while (out.length >= 2 && cross(out[out.length - 2], out[out.length - 1], pt) <= 0) out.pop();
      out.push(pt);
    }
    return out.slice(0, -1);
  };
  return [...half(sorted), ...half(sorted.reverse())];
}

// Draws each box of a scene as a faint block: its outline filled with a light tint, and the
// edges of its top face. Corners turn with the lower body's yaw, like the feet on the floor.
function sceneParts(scene, yaw = viewYaw) {
  const a = typeof yaw === "number" ? yaw : yaw.lower;
  const c = Math.cos(a), s = Math.sin(a);
  const round = (n) => Math.round(n * 100) / 100;
  const str = (pts) => pts.map((pt) => pt.join(",")).join(" ");
  return scene.map(({ corners }) => {
    const all = corners.map(([x, y, z = 0]) => [round(100 + (x - 100) * c + z * s), round(y)]);
    // The top face is the four corners highest on the canvas (smallest y)
    const top = hull(all.map((pt, i) => [pt, corners[i][1]]).sort((m, n) => m[1] - n[1]).slice(0, 4).map((m) => m[0]));
    return `<polygon points="${str(hull(all))}" fill="currentColor" fill-opacity="0.08" stroke-opacity="0.3" stroke-width="2"/>`
      + `<polyline points="${str([...top, top[0]])}" stroke-opacity="0.3" stroke-width="2"/>`;
  }).join("");
}

export function figureParts(p, yaw = viewYaw, scene) {
  const { points: q, depth } = projectPose(p, yaw);
  const fade = (d) => (0.35 + 0.65 * Math.min(1, Math.max(0, (d + 30) / 60))).toFixed(2);
  const avgDepth = (...joints) => joints.reduce((sum, j) => sum + depth[j], 0) / joints.length;
  const line = (...joints) => joints.every((j) => q[j])
    ? `<polyline points="${joints.map((j) => q[j].join(",")).join(" ")}" stroke-opacity="${fade(avgDepth(...joints))}"/>`
    : "";
  const s1 = q.sh1 ? "sh1" : "sh";
  const s2 = q.sh2 ? "sh2" : "sh";
  const spine = q.sc && q.sh && q.hip
    ? `<path d="M${q.sh.join(",")} Q${q.sc.join(",")} ${q.hip.join(",")}" stroke-opacity="${fade(avgDepth("sh", "hip"))}"/>`
    : line("sh", "hip");
  const headRadius = 11 * (1 + 0.1 * Math.min(1, Math.max(-1, depth.head / 30)));
  let headMark = "";
  if (q.hm && q.head) {
    const dx = q.hm[0] - q.head[0], dy = q.hm[1] - q.head[1];
    const k = (0.8 * headRadius) / (Math.hypot(dx, dy) || 1);
    const [x, y] = [dx * k, dy * k];
    headMark = `<line x1="${(q.head[0] - x).toFixed(2)}" y1="${(q.head[1] - y).toFixed(2)}" x2="${(q.head[0] + x).toFixed(2)}" y2="${(q.head[1] + y).toFixed(2)}" stroke-width="1.5" stroke-opacity="${fade(depth.head)}"/>`;
  }
  return `<line x1="10" y1="192" x2="190" y2="192" stroke-width="3" opacity="0.3"/>`
    + (Array.isArray(scene) ? sceneParts(scene, yaw) : "")
    + (q.head ? `<circle cx="${q.head[0]}" cy="${q.head[1]}" r="${headRadius.toFixed(1)}" stroke-opacity="${fade(depth.head)}"/>` : "")
    + headMark
    + (q.nk ? line("sh", "nk") : "")
    + spine
    + (q.hip ? `<circle cx="${q.hip[0]}" cy="${q.hip[1]}" r="5.5" style="fill:var(--accent);stroke:none"/>` : "")
    + line("sh1", "sh2")
    + (q.to ? line("hip", "kn", "an", "to") : line("hip", "kn", "an"))
    + (q.to2 ? line("hip", "kn2", "an2", "to2") : line("hip", "kn2", "an2"))
    + (q.wr ? line(s1, "el", "wr", "ha") : line(s1, "el", "ha"))
    + (q.wr2 ? line(s2, "el2", "wr2", "ha2") : line(s2, "el2", "ha2"));
}

export function figureMarkup(p, yaw = viewYaw, scene) {
  return `<svg viewBox="0 0 200 200" fill="none" stroke="currentColor"
      stroke-width="6" stroke-linecap="round" stroke-linejoin="round">${figureParts(p, yaw, scene)}</svg>`;
}
