// 12 TrailRadar trail tiles. Serves vector tiles (z/x/y.pbf) and TileJSON from one PMTiles file in R2
// (read straight from the bucket binding with range reads). Cached at the Cloudflare edge.
import { PMTiles } from 'pmtiles';
import { api } from './api.js';

const KEY = 'trails/trails.pmtiles';

class R2Source {
  constructor(bucket) { this.bucket = bucket; }
  getKey() { return KEY; }
  async getBytes(offset, length) {
    // pmtiles compares the returned etag itself and reloads its directory cache when the file was replaced.
    const o = await this.bucket.get(KEY, { range: { offset, length } });
    if (!o || !('body' in o)) throw new Error('trails file missing');
    return { data: await o.arrayBuffer(), etag: o.etag };
  }
}

let pm = null;
const get = (env) => (pm ??= new PMTiles(new R2Source(env.BUCKET)));

const CORS = { 'Access-Control-Allow-Origin': '*' };

export async function handle(request, env, cache) {
  const url = new URL(request.url);
  if (url.pathname === '/') return new Response('12 TrailRadar tiles', { headers: CORS });
  if (url.pathname.startsWith('/api/')) return env.DB ? api(request, env, url) : Response.json({ error: 'no db' }, { status: 503, headers: CORS });
  if (url.pathname === '/trails.json') {
    const h = await get(env).getHeader();
    return Response.json({
      tilejson: '3.0.0', name: '12 TrailRadar trails', attribution: '© OpenStreetMap contributors',
      tiles: [`${url.origin}/trails/{z}/{x}/{y}.pbf`], minzoom: h.minZoom, maxzoom: h.maxZoom,
      bounds: [h.minLon, h.minLat, h.maxLon, h.maxLat], vector_layers: [{ id: 'trails', fields: {} }, { id: 'official', fields: {} }],
    }, { headers: { ...CORS, 'Cache-Control': 'public, max-age=600' } });
  }
  const m = url.pathname.match(/^\/trails\/(\d+)\/(\d+)\/(\d+)\.pbf$/);
  if (!m) return new Response('Not found', { status: 404, headers: CORS });
  if (cache) { const hit = await cache.match(request); if (hit) return hit; }
  const [z, x, y] = m.slice(1).map(Number);
  const tile = await get(env).getZxy(z, x, y);
  const headers = { ...CORS, 'Content-Type': 'application/vnd.mapbox-vector-tile', 'Cache-Control': 'public, max-age=21600' };
  if (!tile) return new Response(null, { status: 204, headers });
  const res = new Response(tile.data, { headers });
  if (cache) await cache.put(request, res.clone());
  return res;
}

export default {
  fetch(request, env) {
    return handle(request, env, typeof caches !== 'undefined' ? caches.default : null);
  },
};
