import crypto from 'node:crypto';
import { put } from '@vercel/blob';

const MAX_PICS = 6;
const SAFE_DATA_IMG = /^data:image\/(jpeg|jpg|png|webp);base64,([A-Za-z0-9+/=]+)$/i;
const VALID_SNOW = new Set(['60', '140', '300']);
const VALID_DECO = new Set(['auto', 'hearts', 'stars', 'holly', 'none']);
const VALID_TUNE = new Set(['jingle', 'silent', 'bells']);

function shortId() {
  return crypto.randomBytes(6).toString('base64url').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 8)
    || crypto.randomBytes(4).toString('hex');
}

function str(v, max) {
  return String(v ?? '').slice(0, max);
}

function cleanCard(raw = {}) {
  const c = Number.isInteger(raw.c) && raw.c >= 0 && raw.c < 12 ? raw.c : 0;
  const pos = (Array.isArray(raw.pos) ? raw.pos.slice(0, MAX_PICS) : []).map((p) =>
    Array.isArray(p) && p.length === 3 && p.every((n) => Number.isFinite(n) && n >= 0 && n <= 100) ? p : null
  );
  return {
    c,
    to: str(raw.to, 30),
    from: str(raw.from, 30),
    msg: str(raw.msg, 160),
    photo: str(raw.photo, 3000),
    ink: /^#[0-9a-f]{6}$/i.test(raw.ink) ? raw.ink : '#f4ead2',
    snow: VALID_SNOW.has(String(raw.snow)) ? String(raw.snow) : '140',
    music: !!raw.music,
    deco: VALID_DECO.has(raw.deco) ? raw.deco : 'auto',
    tune: VALID_TUNE.has(raw.tune) ? raw.tune : 'jingle',
    pos,
  };
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'METHOD_NOT_ALLOWED' });
  }

  if (!process.env.BLOB_READ_WRITE_TOKEN) {
    return res.status(503).json({ error: 'STORAGE_NOT_CONFIGURED' });
  }

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {});
    const card = cleanCard(body.card);
    const rawPics = Array.isArray(body.pics) ? body.pics.slice(0, MAX_PICS) : [];
    const id = shortId();

    const uploadedUrls = await Promise.all(
      rawPics.map(async (dataUrl, idx) => {
        if (typeof dataUrl !== 'string') return null;
        const m = dataUrl.match(SAFE_DATA_IMG);
        if (!m) return null;
        const ext = m[1].toLowerCase() === 'jpeg' ? 'jpg' : m[1].toLowerCase();
        const contentType = ext === 'jpg' ? 'image/jpeg' : `image/${ext}`;
        const buf = Buffer.from(m[2], 'base64');
        if (buf.length === 0 || buf.length > 2 * 1024 * 1024) return null;
        const blob = await put(`cards/${id}/photo-${idx}.${ext}`, buf, {
          access: 'public',
          contentType,
          addRandomSuffix: false,
        });
        return blob.url;
      })
    );

    const record = {
      ...card,
      photoUrls: uploadedUrls.filter(Boolean),
      createdAt: new Date().toISOString(),
    };

    await put(`cards/${id}.json`, JSON.stringify(record), {
      access: 'public',
      contentType: 'application/json',
      addRandomSuffix: false,
    });

    return res.status(200).json({ id, path: `/?id=${id}` });
  } catch (err) {
    console.error('save card failed:', err);
    return res.status(500).json({ error: 'SAVE_FAILED' });
  }
}
