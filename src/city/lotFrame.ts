import type { Rect, Side } from './types';

// Lots face different ways, so things on them are placed in the lot's own frame:
// `along` runs along the street edge and `back` runs away from the street.

interface FacingRect {
  rect: Rect;
  frontage: Side;
}

export interface LotFrameRect {
  along: number;
  back: number;
  /** Size parallel to the street. */
  width: number;
  /** Size perpendicular to the street. */
  depth: number;
}

export function lotSize({ rect, frontage }: FacingRect): { width: number; depth: number } {
  return frontage === 'north' || frontage === 'south'
    ? { width: rect.width, depth: rect.height }
    : { width: rect.height, depth: rect.width };
}

export function toWorldRect({ rect, frontage }: FacingRect, local: LotFrameRect): Rect {
  const { along, back, width, depth } = local;
  switch (frontage) {
    case 'north':
      return { x: rect.x + along, y: rect.y + back, width, height: depth };
    case 'south':
      return { x: rect.x + along, y: rect.y + rect.height - back - depth, width, height: depth };
    case 'west':
      return { x: rect.x + back, y: rect.y + along, width: depth, height: width };
    case 'east':
      return { x: rect.x + rect.width - back - depth, y: rect.y + along, width: depth, height: width };
  }
}
