// The city as plain data. All distances are in meters; x grows east, y grows south.
// Every `id` is the item's index in its array, except on `BusRoute`.

export interface Point {
  x: number;
  y: number;
}

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export type Side = 'north' | 'east' | 'south' | 'west';

export interface Intersection extends Point {
  id: number;
}

/** A two-way stretch of street between two neighboring intersections. */
export interface RoadSegment {
  id: number;
  /** Intersection at the west end (horizontal) or north end (vertical). */
  from: number;
  /** Intersection at the east end (horizontal) or south end (vertical). */
  to: number;
  orientation: 'horizontal' | 'vertical';
  /** Distance between the two intersection centers. */
  length: number;
  /** Full width between property lines. Whatever the car lanes don't use is sidewalk. */
  width: number;
  /** Total car lanes, counting both directions. */
  carLanes: number;
}

export type BlockUse = 'homes' | 'jobs' | 'park';

export interface Block {
  id: number;
  column: number;
  row: number;
  use: BlockUse;
  rect: Rect;
  lotIds: number[];
}

export type BuildingKind = 'house' | 'townhouse' | 'midrise' | 'tower';

export interface Building {
  kind: BuildingKind;
  footprint: Rect;
  floors: number;
}

export interface Tree extends Point {
  radius: number;
}

/** A parcel within a block. Buildings belong to lots so a lot can be rebuilt later. */
export interface Lot {
  id: number;
  blockId: number;
  use: 'homes' | 'jobs' | 'parking' | 'park';
  rect: Rect;
  /** Which side of the lot faces its street. */
  frontage: Side;
  /** The road segment this lot opens onto. */
  segmentId: number;
  building: Building | null;
  trees: Tree[];
  /** Set on lots that were parking until they were built on during play. */
  wasParking?: boolean;
}

export interface City {
  bounds: Rect;
  intersections: Intersection[];
  segments: RoadSegment[];
  blocks: Block[];
  lots: Lot[];
}

export const LANE_WIDTH = 3.5;
export const FLOOR_HEIGHT = 3.4;

/** The four things a commuter weighs when choosing how to travel. */
export interface FactorScores {
  time: number;
  cost: number;
  comfort: number;
  reliability: number;
}

export interface Commuter {
  id: number;
  homeLotId: number;
  workLotId: number;
  /** Slightly different for each commuter, so they don't all switch at once. */
  weights: FactorScores;
}

export interface BusRoute {
  /** Stays the same when other routes are deleted, so unlike other ids it is not an index. */
  id: number;
  color: string;
  /** Every intersection the line passes, in order. Buses run both ways along it. */
  intersectionIds: number[];
  /** The intersections from the list above where the bus stops. */
  stopIds: number[];
  busCount: number;
}
