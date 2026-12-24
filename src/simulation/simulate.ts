import type { Point } from '../city/types';
import type { LaneTraffic, Simulate } from './types';

const FREE_SPEED = 13;
/** Road length one queued car takes up. */
const METERS_PER_CAR = 8;

/**
 * Stub: Track A replaces this. It ignores commuters and routes, and makes up traffic that is
 * heaviest downtown and heading inward, so there is something believable to draw.
 */
export const simulate: Simulate = (city, commuters) => {
  const { bounds } = city;
  const center: Point = { x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2 };
  const reach = Math.min(bounds.width, bounds.height) / 2;
  const distanceToCenter = (point: Point) => Math.hypot(point.x - center.x, point.y - center.y);

  return {
    traffic: city.segments.map((segment) => {
      const fromDistance = distanceToCenter(city.intersections[segment.from]);
      const toDistance = distanceToCenter(city.intersections[segment.to]);
      const nearness = Math.max(0, 1 - (fromDistance + toDistance) / 2 / reach);
      const capacity = ((segment.carLanes / 2) * segment.length) / METERS_PER_CAR;

      const laneTraffic = (headingInward: boolean): LaneTraffic => {
        const congestion = headingInward ? 0.1 + 1.1 * nearness : 0.05 + 0.4 * nearness;
        return {
          cars: Math.round(congestion * capacity),
          congestion,
          speed: FREE_SPEED / (1 + 3 * congestion ** 2),
        };
      };
      return {
        forward: laneTraffic(toDistance < fromDistance),
        backward: laneTraffic(fromDistance < toDistance),
      };
    }),
    trips: commuters.map(() => ({
      mode: 'car',
      minutes: 0,
      drivingPath: [],
      carScore: null,
      busScore: null,
    })),
  };
};
