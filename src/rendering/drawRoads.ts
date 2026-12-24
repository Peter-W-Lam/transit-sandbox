import { LANE_WIDTH, type City, type Intersection, type RoadSegment } from '../city/types';
import { palette } from './palette';

const CROSSWALK = { gapFromCorner: 1.2, length: 3, stripe: 0.6 };
const STOP_LINE_OFFSET = CROSSWALK.gapFromCorner + CROSSWALK.length + 1;

/** Below this zoom, lane markings are too thin to read and only add noise. */
const MARKINGS_MIN_ZOOM = 1.3;

/** Streets meeting at an intersection, and the size of the asphalt box where they cross. */
interface Junction {
  at: Intersection;
  roadwayWidth: number;
  roadwayHeight: number;
  streetWidth: number;
  streetHeight: number;
  east?: RoadSegment;
  west?: RoadSegment;
  north?: RoadSegment;
  south?: RoadSegment;
}

const roadwayOf = (segment: RoadSegment) => segment.carLanes * LANE_WIDTH;
const isArterial = (segment: RoadSegment) => segment.carLanes > 2;

export function drawRoads(ctx: CanvasRenderingContext2D, city: City, zoom: number): void {
  const junctions = findJunctions(city);
  drawSidewalks(ctx, city, junctions);
  drawAsphalt(ctx, city, junctions);
  if (zoom >= MARKINGS_MIN_ZOOM) drawMarkings(ctx, city, junctions);
}

function findJunctions(city: City): Junction[] {
  const junctions = city.intersections.map(
    (at): Junction => ({ at, roadwayWidth: 0, roadwayHeight: 0, streetWidth: 0, streetHeight: 0 }),
  );
  for (const segment of city.segments) {
    const from = junctions[segment.from];
    const to = junctions[segment.to];
    const horizontal = segment.orientation === 'horizontal';
    from[horizontal ? 'east' : 'south'] = segment;
    to[horizontal ? 'west' : 'north'] = segment;
    for (const junction of [from, to]) {
      if (horizontal) {
        junction.roadwayHeight = Math.max(junction.roadwayHeight, roadwayOf(segment));
        junction.streetHeight = Math.max(junction.streetHeight, segment.width);
      } else {
        junction.roadwayWidth = Math.max(junction.roadwayWidth, roadwayOf(segment));
        junction.streetWidth = Math.max(junction.streetWidth, segment.width);
      }
    }
  }
  return junctions;
}

/** Adds a strip centered on the segment, running from intersection center to center. */
function addStrip(
  ctx: CanvasRenderingContext2D,
  city: City,
  segment: RoadSegment,
  width: number,
): void {
  const from = city.intersections[segment.from];
  if (segment.orientation === 'horizontal') {
    ctx.rect(from.x, from.y - width / 2, segment.length, width);
  } else {
    ctx.rect(from.x - width / 2, from.y, width, segment.length);
  }
}

function drawSidewalks(ctx: CanvasRenderingContext2D, city: City, junctions: Junction[]): void {
  ctx.beginPath();
  for (const segment of city.segments) addStrip(ctx, city, segment, segment.width);
  for (const { at, streetWidth, streetHeight } of junctions) {
    ctx.rect(at.x - streetWidth / 2, at.y - streetHeight / 2, streetWidth, streetHeight);
  }
  ctx.fillStyle = palette.sidewalk;
  ctx.fill();
}

function drawAsphalt(ctx: CanvasRenderingContext2D, city: City, junctions: Junction[]): void {
  ctx.fillStyle = palette.asphalt;
  ctx.beginPath();
  for (const segment of city.segments) addStrip(ctx, city, segment, roadwayOf(segment));
  for (const { at, roadwayWidth, roadwayHeight } of junctions) {
    ctx.rect(at.x - roadwayWidth / 2, at.y - roadwayHeight / 2, roadwayWidth, roadwayHeight);
  }
  ctx.fill();

  // Rounds off the curb wherever two streets meet at a corner.
  ctx.beginPath();
  for (const junction of junctions) {
    for (const [arm, directionX] of [[junction.east, 1], [junction.west, -1]] as const) {
      for (const [crossArm, directionY] of [[junction.south, 1], [junction.north, -1]] as const) {
        if (!arm || !crossArm) continue;
        const radius = 2.6;
        const x = junction.at.x + (directionX * junction.roadwayWidth) / 2;
        const y = junction.at.y + (directionY * junction.roadwayHeight) / 2;
        ctx.moveTo(x, y);
        ctx.lineTo(x + directionX * radius, y);
        ctx.quadraticCurveTo(x, y, x, y + directionY * radius);
        ctx.closePath();
      }
    }
  }
  ctx.fill();
}

function drawMarkings(ctx: CanvasRenderingContext2D, city: City, junctions: Junction[]): void {
  const centerLines = new Path2D();
  const laneDashes = new Path2D();
  const stopLines = new Path2D();
  const crosswalks = new Path2D();

  for (const segment of city.segments) {
    const horizontal = segment.orientation === 'horizontal';
    const from = junctions[segment.from];
    const to = junctions[segment.to];
    const axis = horizontal ? from.at.y : from.at.x;
    const start = horizontal
      ? from.at.x + from.roadwayWidth / 2
      : from.at.y + from.roadwayHeight / 2;
    const end = horizontal ? to.at.x - to.roadwayWidth / 2 : to.at.y - to.roadwayHeight / 2;

    // Adds a line in the segment's own terms: distance along it, offset from its center.
    const addLine = (path: Path2D, a: number, offsetA: number, b: number, offsetB: number) => {
      if (horizontal) {
        path.moveTo(a, axis + offsetA);
        path.lineTo(b, axis + offsetB);
      } else {
        path.moveTo(axis + offsetA, a);
        path.lineTo(axis + offsetB, b);
      }
    };

    const lineStart = start + STOP_LINE_OFFSET;
    const lineEnd = end - STOP_LINE_OFFSET;
    const halfRoadway = roadwayOf(segment) / 2;

    if (isArterial(segment)) {
      addLine(centerLines, lineStart, -0.25, lineEnd, -0.25);
      addLine(centerLines, lineStart, 0.25, lineEnd, 0.25);
      for (let lane = 1; lane < segment.carLanes / 2; lane++) {
        addLine(laneDashes, lineStart, -lane * LANE_WIDTH, lineEnd, -lane * LANE_WIDTH);
        addLine(laneDashes, lineStart, lane * LANE_WIDTH, lineEnd, lane * LANE_WIDTH);
      }
    } else {
      addLine(laneDashes, lineStart, 0, lineEnd, 0);
    }

    // Traffic keeps right: eastbound cars are south of center, southbound cars west of it.
    const towardEnd = horizontal ? 1 : -1;
    addLine(stopLines, lineEnd, 0, lineEnd, towardEnd * halfRoadway);
    addLine(stopLines, lineStart, 0, lineStart, -towardEnd * halfRoadway);

    const inset = halfRoadway - CROSSWALK.stripe / 2;
    const crossingOffset = CROSSWALK.gapFromCorner + CROSSWALK.length / 2;
    if (hasSignal(from)) {
      addLine(crosswalks, start + crossingOffset, -inset, start + crossingOffset, inset);
    }
    if (hasSignal(to)) {
      addLine(crosswalks, end - crossingOffset, -inset, end - crossingOffset, inset);
    }
  }

  ctx.save();
  ctx.lineCap = 'butt';
  ctx.lineWidth = 0.18;
  ctx.strokeStyle = palette.centerLine;
  ctx.stroke(centerLines);

  ctx.strokeStyle = palette.laneMarking;
  ctx.setLineDash([3, 4]);
  ctx.stroke(laneDashes);

  ctx.setLineDash([]);
  ctx.lineWidth = 0.45;
  ctx.stroke(stopLines);

  ctx.setLineDash([CROSSWALK.stripe, CROSSWALK.stripe]);
  ctx.lineWidth = CROSSWALK.length;
  ctx.stroke(crosswalks);
  ctx.restore();
}

function hasSignal({ north, east, south, west }: Junction): boolean {
  return [north, east, south, west].some((segment) => segment && isArterial(segment));
}
