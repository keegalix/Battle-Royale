// Value noise for the shape of the land. Whole-number hashing, so it gives the same answer on every machine.
export const hash = (x: number, y: number) => { let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
export const vn = (x: number, y: number) => {
  const i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, u = a * a * (3 - 2 * a), v = b * b * (3 - 2 * b);
  return (hash(i, j) * (1 - u) + hash(i + 1, j) * u) * (1 - v) + (hash(i, j + 1) * (1 - u) + hash(i + 1, j + 1) * u) * v;
};
/** Three octaves, about -1..1. */
export const fbm = (x: number, y: number) => (vn(x, y) * 4 + vn(x * 2.03 + 17.3, y * 2.03 + 5.1) * 2 + vn(x * 4.1 + 3.7, y * 4.1 + 29.9)) / 3.5 - 1;
/** Sharp crests, 0..1. */
export const ridge = (x: number, y: number) => 1 - Math.abs(vn(x, y) * 2 - 1);
