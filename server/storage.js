/**
 * storage.js — saves event posters uploaded from the admin dashboard.
 *
 * With SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY set, posters go to a public Supabase
 * Storage bucket ("posters", created automatically) and the poster link is the file's
 * public Supabase URL. That is required on Vercel, where the server cannot keep files.
 *
 * Without them (only on your own computer), posters are saved to server/data/uploads
 * and served from /uploads, as before.
 */
const fs = require('fs');
const path = require('path');

const BUCKET = process.env.SUPABASE_BUCKET || 'posters';
const LOCAL_DIR = path.join(__dirname, 'data', 'uploads');

const base = () => String(process.env.SUPABASE_URL || '').replace(/\/+$/, '');
const storageEnabled = () => !!(process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY);

/* new-style keys (sb_secret_...) go in the apikey header only; legacy service_role JWTs go in both */
function authHeaders() {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  return key.startsWith('sb_') ? { apikey: key } : { apikey: key, Authorization: `Bearer ${key}` };
}

let bucketReady = false;
async function ensureBucket() {
  if (bucketReady) return;
  const res = await fetch(`${base()}/storage/v1/bucket`, {
    method: 'POST',
    headers: { ...authHeaders(), 'Content-Type': 'application/json' },
    body: JSON.stringify({ id: BUCKET, name: BUCKET, public: true }),
  });
  // 200 = created; 400/409 "already exists" = fine
  if (!res.ok && ![400, 409].includes(res.status)) throw new Error(`Storage bucket ${res.status}: ${(await res.text()).slice(0, 200)}`);
  bucketReady = true;
}

/* saves the image and returns the URL to show it */
async function savePoster(buffer, ext, contentType) {
  const file = `poster-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}.${ext}`;

  if (!storageEnabled()) {
    fs.mkdirSync(LOCAL_DIR, { recursive: true });
    fs.writeFileSync(path.join(LOCAL_DIR, file), buffer);
    return '/uploads/' + file;
  }

  await ensureBucket();
  const res = await fetch(`${base()}/storage/v1/object/${BUCKET}/${file}`, {
    method: 'POST',
    headers: { ...authHeaders(), 'Content-Type': contentType, 'x-upsert': 'true' },
    body: buffer,
  });
  if (!res.ok) throw new Error(`Storage upload ${res.status}: ${(await res.text()).slice(0, 200)}`);
  return `${base()}/storage/v1/object/public/${BUCKET}/${file}`;
}

module.exports = { savePoster, storageEnabled, LOCAL_DIR };
