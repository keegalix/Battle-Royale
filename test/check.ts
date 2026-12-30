// ok(condition, text) prints a line and makes the test file fail if any check failed.
let bad = 0;
export function ok(c: unknown, text: string) { console.log((c ? 'ok   ' : 'FAIL ') + text); if (!c) { bad++; process.exitCode = 1; } }
export const near = (a: number, b: number, by: number, text: string) => ok(Math.abs(a - b) <= by, `${text}: ${a.toFixed(3)}, expected ${b} within ${by}`);
export const failed = () => bad;
