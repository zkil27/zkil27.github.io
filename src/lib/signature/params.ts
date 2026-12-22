/**
 * The signature field, "Full stop · Snap". One source of truth for the site layer, the flight
 * background and the brand exports.
 *
 * Unit: a 2.5px square, the shape of the wordmark's dot. Rule: at rest every square sits on a
 * hidden brick lattice; cursor and scroll knock squares loose (a few px, tipping toward a
 * diamond) and they click back one by one as the disturbance fades. Colour: ink, with a slow
 * lavender breath drifting through it, and a lavender flush on squares while they are loose.
 *
 * Geometry is baked into the GLSL; the rest is read every frame, so `?sig=tune` (dev) can move it.
 */
export const SIG = {
  /** lattice pitch in CSS px; odd rows shift by half a column */
  sx: 12,
  sy: 10,
  /** square side, CSS px */
  unit: 2.5,
  /** energy grid cell, CSS px */
  cell: 16,
  /** loose state: offset (x, y) in px and turn in radians, at full disturbance */
  offX: 7,
  offY: 5,
  turn: 0.8,

  /** alpha at rest and fully loose, per ground. Light marks on ink read far louder than dark
      marks on paper at the same alpha, so ink runs at about a quarter. Alphas are sRGB
      (every surface blends the squares in sRGB). */
  restPaper: 0.055,
  restInk: 0.014,
  loosePaper: 0.12,
  looseInk: 0.035,
  /** resting alpha after the idle fade, as a share of the resting alpha */
  idleRest: 0.66,
  /** seconds without input before the field fades, and the fade in/out times */
  idleAfter: 2.5,
  idleIn: 0.4,
  idleOut: 2,

  /** the lavender breath: cycle in seconds and amount 0..1 */
  breath: true,
  breathCycle: 9,
  breathAmount: 0.45,
  /** loose squares flush lavender */
  flush: true,

  /** the brand light, "Streak flow", on the site at ambient strength (2026-12-03). It replaces the
      breath patches; the breath clock still drives its drift. lightPaper/lightInk: extra alpha at
      full light per ground. lightLen: streak length in lattice cells (at most 1.2 on the site,
      where the shader searches a 5 x 3 neighbourhood). lightX/Y: its place in the viewport;
      lightSize: in viewport short sides; lightSpeed scales its clock. */
  light: true,
  lightPaper: 0.34,
  lightInk: 0.3,
  lightLen: 1.1,
  lightX: 0.64,
  lightY: 0.4,
  lightSize: 0.9,
  lightSpeed: 0.6,

  /** global multiplier on every alpha */
  strength: 1,
  /** frame rate of the ambient breath clock */
  fps: 20,
};
export type SigParams = typeof SIG;
