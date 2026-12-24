import type { Point } from '../city/types';
import type { OverlayLayer } from '../rendering/overlay';

/** Where the pointer is on the map, in world meters. */
export interface MapPointer extends Point {
  /** Multiply a distance in screen pixels by this to get meters, such as for click tolerance. */
  metersPerPixel: number;
}

/** What the mouse and keyboard do on the map. Drag, scroll and pinch always move the camera. */
export interface Tool {
  /** CSS cursor while the tool is active. */
  cursor?: string;
  click?(pointer: MapPointer): void;
  /** Null when the pointer leaves the map or starts dragging it. */
  hover?(pointer: MapPointer | null): void;
  key?(event: KeyboardEvent): void;
  /** Called when the player switches to another tool. Drop any unfinished work here. */
  deactivate?(): void;
  /** Draws unfinished work, such as a line being laid out, on top of everything else. */
  draw?: OverlayLayer;
}
