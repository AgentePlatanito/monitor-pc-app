/**
 * Minimum bar ceilings. LHM's `Max` is the highest value seen since LHM
 * started, not a hardware limit; the floor keeps a bar from filling up when
 * LHM has only been running for a short time.
 */
export const CPU_CLOCK_FLOOR_MHZ = 5000;
export const CPU_POWER_FLOOR_W = 125; // typical desktop Intel PL1
export const GPU_POWER_FLOOR_W = 200;

/** `value` as a 0–100 percentage of `Math.max(max, floor)`. */
export function scalePercent(value: number, max: number, floor: number): number {
  const ceiling = Math.max(max, floor);
  if (!(ceiling > 0)) return 0;
  return Math.min(Math.max((value / ceiling) * 100, 0), 100);
}
