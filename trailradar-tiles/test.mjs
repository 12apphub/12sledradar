// Local check: serve a PMTiles file through the worker with a fake R2 bucket.
import { readFileSync } from 'node:fs';
import { handle } from './worker.js';
const buf = readFileSync(process.argv[2]);
const env = { BUCKET: { async get(k, o) {
  const { offset, length } = o.range;
  const b = buf.subarray(offset, offset + length);
  return { body: true, etag: 'x', arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.length) };
} } };
const tj = await (await handle(new Request('https://tiles.12apphub.com/trails.json'), env)).json();
console.log('tilejson', tj.minzoom, tj.maxzoom, tj.tiles[0]);
const n = 2 ** 14, x = Math.floor(((23.305 + 180) / 360) * n), lr = (42.605 * Math.PI) / 180, y = Math.floor(((1 - Math.log(Math.tan(lr) + 1 / Math.cos(lr)) / Math.PI) / 2) * n);
const t = await handle(new Request(`https://tiles.12apphub.com/trails/14/${x}/${y}.pbf`), env);
const len = (await t.arrayBuffer()).byteLength;
console.log('tile', t.status, len, 'bytes');
const e = await handle(new Request('https://tiles.12apphub.com/trails/14/0/0.pbf'), env);
console.log('empty', e.status);
if (t.status !== 200 || !len || e.status !== 204) process.exit(1);
