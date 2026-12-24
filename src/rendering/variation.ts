/** A repeatable 0-to-1 value for cosmetic details, so they don't flicker between frames. */
export function variation(id: number, salt: number): number {
  let h = Math.imul(id + 1, 0x9e3779b1) ^ Math.imul(salt + 1, 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}

export function pick<T>(options: readonly T[], id: number, salt: number): T {
  return options[Math.floor(variation(id, salt) * options.length)];
}
