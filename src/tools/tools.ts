import type { Game, ToolName } from '../game/game';
import { createBusTool, type BusTool } from './busTool';
import { createInspectTool } from './inspectTool';
import type { Tool } from './tool';

/** One tool for each name. Tools that a panel needs to talk to keep their own type. */
export interface Tools extends Record<ToolName, Tool> {
  bus: BusTool;
}

/** A new tool goes in this list, and its name in `ToolName`. */
export function createTools(game: Game): Tools {
  return {
    inspect: createInspectTool(game),
    bus: createBusTool(game),
  };
}
