import { list } from '@vercel/blob';

const VALID_ID = /^[a-z0-9]{6,16}$/;

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'METHOD_NOT_ALLOWED' });
  }

  if (!process.env.BLOB_READ_WRITE_TOKEN) {
    return res.status(503).json({ error: 'STORAGE_NOT_CONFIGURED' });
  }

  const id = String(req.query?.id || '').toLowerCase();
  if (!VALID_ID.test(id)) {
    return res.status(400).json({ error: 'INVALID_ID' });
  }

  try {
    const pathname = `cards/${id}.json`;
    const { blobs } = await list({ prefix: pathname, limit: 1 });
    const match = blobs.find((b) => b.pathname === pathname);
    if (!match) {
      return res.status(404).json({ error: 'NOT_FOUND' });
    }

    const r = await fetch(match.url);
    if (!r.ok) {
      return res.status(404).json({ error: 'NOT_FOUND' });
    }

    const data = await r.json();
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    return res.status(200).json(data);
  } catch (err) {
    console.error('load card failed:', err);
    return res.status(500).json({ error: 'LOAD_FAILED' });
  }
}
