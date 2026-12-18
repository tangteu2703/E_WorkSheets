/* =========================================================
   gia-pha-media — Cloudflare Worker trước bucket R2 chứa ảnh gia phả.

   PUT    /upload?folder=persons|events|albums|cover&ext=webp   (body = file ảnh)
          → 200 { key, url }
   GET    /img/<key>                                             → trả ảnh, cache 1 năm
   DELETE /img/<key>                                             → xoá ảnh

   Bảo vệ:
   - Chỉ nhận PUT/DELETE từ các trang nằm trong ALLOWED_ORIGINS.
   - Chỉ nhận ảnh (jpeg/png/webp/gif/avif), tối đa MAX_BYTES.
   - Nếu đặt secret UPLOAD_KEY thì PUT/DELETE phải gửi kèm header X-Upload-Key.
   ========================================================= */

const TYPES = {
  'image/webp': 'webp', 'image/jpeg': 'jpg', 'image/png': 'png',
  'image/gif': 'gif', 'image/avif': 'avif'
};
const FOLDERS = ['persons', 'events', 'albums', 'cover'];

function corsHeaders(origin, env) {
  const allowed = (env.ALLOWED_ORIGINS || '').split(',').map(s => s.trim()).filter(Boolean);
  const ok = origin && (allowed.includes('*') || allowed.includes(origin));
  return {
    'Access-Control-Allow-Origin': ok ? origin : (allowed[0] || '*'),
    'Access-Control-Allow-Methods': 'GET, PUT, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, X-Upload-Key',
    'Access-Control-Max-Age': '86400',
    'Vary': 'Origin',
    _ok: ok
  };
}
function json(body, status, cors) {
  const h = { ...cors, 'Content-Type': 'application/json; charset=utf-8' };
  delete h._ok;
  return new Response(JSON.stringify(body), { status, headers: h });
}
function randomId() {
  const a = new Uint8Array(12);
  crypto.getRandomValues(a);
  return Array.from(a, b => b.toString(16).padStart(2, '0')).join('');
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const origin = request.headers.get('Origin') || '';
    const cors = corsHeaders(origin, env);
    const headersOut = { ...cors }; delete headersOut._ok;

    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: headersOut });

    /* ---------- Xem ảnh: ai cũng xem được, cache lâu ---------- */
    if (request.method === 'GET' && url.pathname.startsWith('/img/')) {
      const key = decodeURIComponent(url.pathname.slice(5));
      const obj = await env.BUCKET.get(key);
      if (!obj) return new Response('Not found', { status: 404, headers: headersOut });
      const h = new Headers();
      obj.writeHttpMetadata(h);
      h.set('ETag', obj.httpEtag);
      h.set('Cache-Control', 'public, max-age=31536000, immutable');
      // Cho phép mọi trang vẽ ảnh lên canvas (xuất file in A3/A2).
      h.set('Access-Control-Allow-Origin', '*');
      return new Response(obj.body, { headers: h });
    }

    /* ---------- Ghi / xoá: chỉ từ trang gia phả ---------- */
    if (request.method === 'PUT' || request.method === 'DELETE') {
      if (!cors._ok) return json({ error: 'Origin không được phép: ' + origin }, 403, cors);
      if (env.UPLOAD_KEY && request.headers.get('X-Upload-Key') !== env.UPLOAD_KEY) {
        return json({ error: 'Sai mã tải ảnh' }, 401, cors);
      }
    }

    if (request.method === 'PUT' && url.pathname === '/upload') {
      const type = (request.headers.get('Content-Type') || '').split(';')[0].trim().toLowerCase();
      const ext = TYPES[type];
      if (!ext) return json({ error: 'Chỉ nhận file ảnh (webp, jpeg, png, gif, avif)' }, 415, cors);
      const max = Number(env.MAX_BYTES || 6 * 1024 * 1024);
      const len = Number(request.headers.get('Content-Length') || 0);
      if (len > max) return json({ error: 'Ảnh quá lớn' }, 413, cors);

      const body = await request.arrayBuffer();
      if (body.byteLength > max) return json({ error: 'Ảnh quá lớn' }, 413, cors);
      if (!body.byteLength) return json({ error: 'File rỗng' }, 400, cors);

      const folder = FOLDERS.includes(url.searchParams.get('folder')) ? url.searchParams.get('folder') : 'albums';
      const d = new Date();
      const key = folder + '/' + d.getUTCFullYear() + '/' + String(d.getUTCMonth() + 1).padStart(2, '0')
                + '/' + randomId() + '.' + ext;
      await env.BUCKET.put(key, body, {
        httpMetadata: { contentType: type, cacheControl: 'public, max-age=31536000, immutable' }
      });
      const base = env.PUBLIC_BASE_URL ? env.PUBLIC_BASE_URL.replace(/\/$/, '') : url.origin + '/img';
      return json({ key, url: base + '/' + key }, 200, cors);
    }

    if (request.method === 'DELETE' && url.pathname.startsWith('/img/')) {
      const key = decodeURIComponent(url.pathname.slice(5));
      if (!FOLDERS.some(f => key.startsWith(f + '/'))) return json({ error: 'Key không hợp lệ' }, 400, cors);
      await env.BUCKET.delete(key);
      return json({ ok: true }, 200, cors);
    }

    return json({ error: 'Not found' }, 404, cors);
  }
};
