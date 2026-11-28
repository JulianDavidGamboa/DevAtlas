// Geometry of the isometric diagrams (see design/Main.dc.html).

export type Point = readonly [x: number, y: number];

export interface Link {
  from: Point;
  to: Point;
  /** SVG path data of the segment. */
  d: string;
}

const round = (value: number) => Math.round(value * 10) / 10;

/** Segment between two centers, shortened at both ends to clear the entities. */
export function connect(a: Point, b: Point, startGap: number, endGap: number): Link {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const length = Math.hypot(dx, dy);
  const from: Point = [a[0] + (dx / length) * startGap, a[1] + (dy / length) * startGap];
  const to: Point = [b[0] - (dx / length) * endGap, b[1] - (dy / length) * endGap];

  return { from, to, d: `M${round(from[0])} ${round(from[1])}L${round(to[0])} ${round(to[1])}` };
}

/** Point at a fraction (0 to 1) of the link. */
export function pointAlong({ from, to }: Link, fraction: number): Point {
  return [
    round(from[0] + (to[0] - from[0]) * fraction),
    round(from[1] + (to[1] - from[1]) * fraction),
  ];
}

/** SVG paths of a block: a diamond top of half size w x h, extruded by `depth`. */
export function block([x, y]: Point, w: number, h: number, depth: number) {
  const left = x - w;
  const right = x + w;
  const front = y + h + depth;

  return {
    top: `M${left} ${y}L${x} ${y - h}L${right} ${y}L${x} ${y + h}Z`,
    left: `M${left} ${y}L${x} ${y + h}L${x} ${front}L${left} ${y + depth}Z`,
    right: `M${x} ${y + h}L${right} ${y}L${right} ${y + depth}L${x} ${front}Z`,
    outline: `M${left} ${y}L${x} ${y - h}L${right} ${y}L${right} ${y + depth}L${x} ${front}L${left} ${y + depth}Z`,
    edges: `M${left} ${y}L${x} ${y + h}L${right} ${y}M${x} ${y + h}L${x} ${front}`,
    highlight: `M${left + 5} ${y + 1}L${x} ${y - h + 2.5}L${right - 5} ${y + 1}`,
    shadow: `M${left} ${y + depth}L${x} ${front}L${right} ${y + depth}L${x} ${y - h + depth}Z`,
  };
}
