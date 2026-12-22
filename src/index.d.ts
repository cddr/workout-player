// Type declarations for @cddr/workout-player. The library is plain JavaScript; these
// describe its public API for TypeScript users and editors. They add nothing at runtime.

// ---- Figures -------------------------------------------------------------------------

/** A joint's position: x and y on the 200×200 canvas (floor at y = 192), z toward the viewer. */
export type JointPosition = [x: number, y: number, z?: number];

/**
 * A pose: joint name to position. Give every pose `head`, `sh`, `hip`, `kn` and `an`; the
 * others (`nk`, `hm`, `sc`, `sh1`, `sh2`, `el`, `wr`, `ha`, `el2`, `wr2`, `ha2`, `kn2`, `an2`, `to`, `to2`)
 * are optional. See docs/exercise-format.md.
 */
export type FigurePose = Record<string, JointPosition>;

/** Turn about the vertical, in radians. The upper body can turn separately from the lower. */
export type FigureYaw = number | { upper: number; lower: number };

/**
 * One box of the equipment a figure uses, in the same canvas coordinates as the joints (y down,
 * floor near y = 192). `corners` holds its eight corners. Drawn behind the body.
 */
export interface SceneBox {
  item: string;
  box: string;
  corners: JointPosition[];
}

interface FigureAngles {
  /** Equipment to draw: the same for every frame. Optional. */
  scene?: SceneBox[];
  /** A turn for each pose, in radians once loaded (degrees in the file). */
  turn?: number[];
  /**
   * A fixed turn for the whole exercise, in radians once loaded (degrees in the file).
   * Older figures use this. New ones use `views`, which replaces it.
   */
  yawOffset?: number;
  /**
   * A yaw offset for each view, in radians once loaded (degrees in the file). The first is
   * the main view. Replaces `yawOffset`: when `views` is present, `yawOffset` is ignored.
   */
  views?: number[];
  /**
   * Seconds for one loop: all of a `path`, or one a to b to a cycle. Without it, each pose
   * lasts 1.2 seconds. Ignored if it isn't a positive, finite number.
   */
  loop?: number;
}

/**
 * Two poses played back and forth, or a loop through several poses. With `path`, `a` and
 * `b` are ignored except that `a` is still used for the thumbnail. Tell them apart with
 * `"path" in figure`.
 */
export type Figure =
  | (FigureAngles & { a: FigurePose; b: FigurePose })
  | (FigureAngles & { path: FigurePose[]; a?: FigurePose; b?: FigurePose });

/** The base viewing angle, in radians. */
export const viewYaw: number;

/**
 * The pose and view angle at a moment: `elapsedMs` into the movement (1.2 s a pose, unless the figure sets `loop`) and
 * `nowMs` on the clock that drives the gentle sway. `view` is the index into the figure's `views`
 * (0, the main view, by default); an index past the end draws the first view. A negative
 * `elapsedMs` wraps round the loop.
 */
export function figureFrame(
  figure: Figure,
  elapsedMs: number,
  nowMs: number,
  view?: number,
): { pose: FigurePose; yaw: FigureYaw; scene?: SceneBox[] };

/**
 * SVG elements for a pose (lines, circles, the floor), without the enclosing `<svg>`. Pass the
 * `scene` that `figureFrame` returns to draw equipment after the floor and before the body.
 */
export function figureParts(pose: FigurePose, yaw?: FigureYaw, scene?: SceneBox[]): string;

/** A complete `<svg>` for a pose, drawn in `currentColor`. Pass `scene` to draw equipment. */
export function figureMarkup(pose: FigurePose, yaw?: FigureYaw, scene?: SceneBox[]): string;

// ---- Content -------------------------------------------------------------------------

/** An entry in a routine's `exercises`: an exercise id, or an id with timings for this routine. */
export type RoutineEntry = string | { id: string; duration?: number; rest?: number };

/** A routine file, `routines/<id>.json`. */
export interface Routine {
  name: string;
  /** Seconds of "get ready" before the first exercise. */
  getReadyTime: number;
  /** Seconds of 3-2-1 countdown before each later exercise. */
  countdownBeep: number;
  /** Rest after each exercise, in seconds. Defaults to 15. */
  defaultRest?: number;
  exercises: RoutineEntry[];
  [key: string]: unknown;
}

/** An exercise file, `exercises/<id>.json`. */
export interface Exercise {
  name: string;
  /** Path to the spoken clip, for example `audio/plank.m4a`. */
  audio: string;
  /** The phrase to speak when generating the clip. Defaults to `name`. */
  say?: string;
  /** Default duration in seconds. */
  duration?: number;
  figure?: Figure;
  [key: string]: unknown;
}

/** An exercise as loaded into a routine: its id, and the routine's timings applied. */
export interface WorkoutExercise extends Exercise {
  id: string;
  duration: number;
  rest: number;
}

/** A routine as `loadRoutine` returns it, with its exercises loaded in order. */
export interface LoadedRoutine extends Routine {
  workout: WorkoutExercise[];
}

/** An entry in `routines.json`. */
export interface RoutineListEntry {
  id: string;
  name: string;
  [key: string]: unknown;
}

export interface LoaderOptions {
  /** Where the content is. Paths are joined to it. */
  contentBase?: string;
  /** Headers to send with every request, for example to unlock protected content. */
  contentHeaders?: () => Record<string, string>;
}

export interface Loader {
  contentUrl(path: string): string;
  headers(): Record<string, string>;
  fetchJson<T = unknown>(path: string): Promise<T>;
  loadRoutineList(): Promise<RoutineListEntry[]>;
  loadRoutine(id: string): Promise<LoadedRoutine>;
}

export function createLoader(options?: LoaderOptions): Loader;

/** Where the spoken cues live in the content. */
export const cuePaths: {
  getReady: string;
  rest: string;
  done: string;
  count: (n: number) => string;
  /** Halfway-through encouragement, rotating through five clips by exercise. */
  encourage: (n: number) => string;
};

// ---- Timer ---------------------------------------------------------------------------

/** One step of a routine, as `buildSegments` works it out. */
export interface Segment {
  /** "GET READY", "REST", or the exercise's name. */
  state: string;
  seconds: number;
  upNext: string;
  say?: string;
  beeps?: number;
  halfway?: number | null;
  encourage?: string;
  figure?: Figure;
  exercise?: string;
}

export interface TimerEvents {
  step: {
    index: number;
    total: number;
    state: string;
    upNext: string;
    seconds: number;
    figure: Figure | null;
    exercise: string | null;
  };
  tick: { remaining: number };
  cue: { src: string; count?: undefined } | { count: number; src?: undefined };
  exerciseComplete: { exercise: string };
  exerciseSkipped: { exercise: string };
  finish: Record<string, never>;
}

export interface TimerOptions {
  /** Milliseconds between ticks. Defaults to 1000. */
  tickMs?: number;
  /** Where `setInterval` and `clearInterval` come from. Defaults to `globalThis`; tests pass a fake. */
  clock?: {
    setInterval(fn: () => void, ms: number): unknown;
    clearInterval(handle: unknown): void;
  };
}

export interface Timer {
  segments: Segment[];
  /** Subscribes to an event. Returns a function that unsubscribes. */
  on<E extends keyof TimerEvents>(event: E, fn: (detail: TimerEvents[E]) => void): () => void;
  start(): void;
  pause(): void;
  resume(): void;
  /** Ends the current step early. Does nothing when the timer isn't running. */
  skip(): void;
  stop(): void;
}

export function buildSegments(routine: LoadedRoutine): Segment[];
export function createTimer(routine: LoadedRoutine, options?: TimerOptions): Timer;
