/**
 * Image storage.
 *   - ImageKit (production): uploads through ImageKit's REST upload API, so files are served from
 *     ImageKit's CDN (ik.imagekit.io) with on-the-fly resizing (?tr=w-800).
 *   - Local disk (development / tests only, when no ImageKit key is configured): files land in
 *     backend/uploads and are served at /uploads.
 * The rest of the app only sees { url, fileId, provider }.
 */
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import config from '../config.js';
import { HttpError } from './httpError.js';
import { fetchWithRetry } from './retry.js';

const here = path.dirname(fileURLToPath(import.meta.url));
export const LOCAL_UPLOAD_DIR = process.env.UPLOAD_DIR || path.resolve(here, '../../uploads');

const basicAuth = () => `Basic ${Buffer.from(`${config.imagekit.privateKey}:`).toString('base64')}`;

export const storageProvider = () => (config.imagekit.privateKey ? 'imagekit' : config.isProd ? 'none' : 'local');

async function uploadImageKit(file, { ownerId }) {
  const form = new FormData();
  form.append('file', new Blob([file.buffer], { type: file.mime }), file.name);
  form.append('fileName', file.name);
  form.append('folder', config.imagekit.folder);
  form.append('useUniqueFileName', 'true');
  form.append('tags', `nestquest,owner-${ownerId}`);
  const res = await fetchWithRetry(
    'https://upload.imagekit.io/api/v1/files/upload',
    { method: 'POST', headers: { Authorization: basicAuth() }, body: form },
    { retries: 2, timeoutMs: 60_000 },
  );
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    console.error('[storage] ImageKit upload failed', res.status, body.slice(0, 300));
    throw new HttpError(502, 'Image upload failed. Please try again.');
  }
  const data = await res.json();
  return { url: data.url, fileId: data.fileId, provider: 'imagekit' };
}

async function uploadLocal(file) {
  await fs.mkdir(LOCAL_UPLOAD_DIR, { recursive: true });
  const name = `${Date.now()}-${crypto.randomBytes(8).toString('hex')}.${file.ext}`;
  await fs.writeFile(path.join(LOCAL_UPLOAD_DIR, name), file.buffer);
  return { url: `/uploads/${name}`, fileId: name, provider: 'local' };
}

/** Upload already-validated images ({ buffer, mime, ext, name }). Rolls back on partial failure. */
export async function uploadImages(files, ctx) {
  const provider = storageProvider();
  if (provider === 'none') throw new HttpError(503, 'Image uploads are not configured on this server.');
  const done = [];
  try {
    for (const file of files) {
      done.push(provider === 'imagekit' ? await uploadImageKit(file, ctx) : await uploadLocal(file));
    }
    return done;
  } catch (err) {
    await deleteImages(done);
    throw err;
  }
}

/** Best-effort delete; never throws (a leftover CDN file must not break the user's request). */
export async function deleteImages(images = []) {
  await Promise.all(
    images.map(async (img) => {
      try {
        if (img.provider === 'imagekit' && img.fileId && config.imagekit.privateKey) {
          const res = await fetchWithRetry(
            `https://api.imagekit.io/v1/files/${encodeURIComponent(img.fileId)}`,
            { method: 'DELETE', headers: { Authorization: basicAuth() } },
            { retries: 2 },
          );
          if (!res.ok && res.status !== 404) console.warn('[storage] ImageKit delete failed', res.status, img.fileId);
        } else if (img.provider === 'local' && img.fileId && /^[\w.-]+$/.test(img.fileId)) {
          await fs.rm(path.join(LOCAL_UPLOAD_DIR, img.fileId), { force: true });
        }
      } catch (err) {
        console.warn('[storage] delete failed', img.fileId, err.message);
      }
    }),
  );
}
