import type { IncomingMessage, ServerResponse } from 'http';
import crypto from 'crypto';

interface ExtendedRequest extends IncomingMessage {
  body?: unknown;
  query?: Record<string, unknown>;
}

interface ExtendedResponse extends ServerResponse {
  status: (statusCode: number) => ExtendedResponse;
  json: (data: unknown) => void;
  send: (body: unknown) => void;
}

const MAX_DATA_URL_BYTES = 750 * 1024; // ~750 KB base64 (< 1 MiB Firestore doc limit)

const b64url = (input: string | Buffer): string =>
  Buffer.from(input).toString('base64').replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');

async function getFirestoreToken(): Promise<{ token: string; projectId: string; databaseId: string }> {
  const rawSa = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
  if (!rawSa) {
    throw new Error('FIREBASE_ADMIN_NOT_CONFIGURED');
  }
  const sa = JSON.parse(rawSa);
  const projectId = process.env.FIREBASE_PROJECT_ID || sa.project_id || 'simposio-carangola';
  const databaseId = process.env.FIRESTORE_DATABASE_ID || '(default)';

  const now = Math.floor(Date.now() / 1000);
  const header = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claim = b64url(
    JSON.stringify({
      iss: sa.client_email,
      scope: 'https://www.googleapis.com/auth/datastore',
      aud: 'https://oauth2.googleapis.com/token',
      exp: now + 300,
      iat: now
    })
  );
  const unsigned = `${header}.${claim}`;
  const sign = crypto.createSign('RSA-SHA256');
  sign.update(unsigned);
  const jwt = `${unsigned}.${b64url(sign.sign(sa.private_key))}`;

  const resp = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: `grant_type=urn:ietf:params:oauth:grant-type:jwt-bearer&assertion=${jwt}`
  });
  if (!resp.ok) {
    throw new Error(`OAUTH_TOKEN_ERROR_${resp.status}`);
  }
  const data = (await resp.json()) as { access_token: string };
  return { token: data.access_token, projectId, databaseId };
}

async function readJsonBody(req: ExtendedRequest): Promise<Record<string, unknown>> {
  if (req.body && typeof req.body === 'object') {
    return req.body as Record<string, unknown>;
  }
  if (typeof req.body === 'string') {
    return JSON.parse(req.body || '{}');
  }
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  const raw = Buffer.concat(chunks).toString('utf-8');
  return raw ? (JSON.parse(raw) as Record<string, unknown>) : {};
}

export default async function handler(req: ExtendedRequest, res: ExtendedResponse): Promise<void> {
  try {
    if (req.method === 'GET') {
      const reqUrl = new URL(req.url || '/', 'http://localhost');
      const id = String(req.query?.id || reqUrl.searchParams.get('id') || '').trim();
      if (!/^[a-zA-Z0-9_-]{6,80}$/.test(id)) {
        res.status(400).json({ error: 'INVALID_PHOTO_ID' });
        return;
      }

      const { token, projectId, databaseId } = await getFirestoreToken();
      const docUrl = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/${databaseId}/documents/social_post_photos/${id}`;
      const docResp = await fetch(docUrl, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (docResp.status === 404) {
        res.status(404).json({ error: 'PHOTO_NOT_FOUND' });
        return;
      }
      if (!docResp.ok) {
        res.status(502).json({ error: `FIRESTORE_READ_ERROR_${docResp.status}` });
        return;
      }

      const docData = (await docResp.json()) as {
        fields?: {
          mimeType?: { stringValue?: string };
          base64Data?: { stringValue?: string };
        };
      };
      const mimeType = docData.fields?.mimeType?.stringValue || 'image/jpeg';
      const base64Data = docData.fields?.base64Data?.stringValue || '';
      if (!base64Data) {
        res.status(404).json({ error: 'PHOTO_EMPTY' });
        return;
      }

      const buf = Buffer.from(base64Data, 'base64');
      res.statusCode = 200;
      res.setHeader('Content-Type', mimeType);
      res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      res.end(buf);
      return;
    }

    if (req.method === 'POST') {
      const body = await readJsonBody(req);
      const dataUrl = String(body.dataUrl || '').trim();
      const match = dataUrl.match(/^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=]+)$/i);
      if (!match) {
        res.status(400).json({ error: 'INVALID_IMAGE_DATA_URL' });
        return;
      }
      const mimeType = match[1].toLowerCase() === 'image/jpg' ? 'image/jpeg' : match[1].toLowerCase();
      const base64Data = match[2];
      if (base64Data.length > MAX_DATA_URL_BYTES) {
        res.status(413).json({ error: 'IMAGE_TOO_LARGE_AFTER_COMPRESSION' });
        return;
      }

      const id = `photo_${Date.now().toString(36)}_${crypto.randomBytes(6).toString('hex')}`;
      const { token, projectId, databaseId } = await getFirestoreToken();
      const createUrl = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/${databaseId}/documents/social_post_photos?documentId=${id}`;
      const createResp = await fetch(createUrl, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          fields: {
            id: { stringValue: id },
            mimeType: { stringValue: mimeType },
            base64Data: { stringValue: base64Data },
            createdAt: { stringValue: new Date().toISOString() }
          }
        })
      });
      if (!createResp.ok) {
        res.status(502).json({ error: `FIRESTORE_WRITE_ERROR_${createResp.status}` });
        return;
      }

      res.status(200).json({
        imageUrl: `/api/social/photo?id=${id}`,
        storagePath: `firestore:social_post_photos/${id}`
      });
      return;
    }

    res.status(405).json({ error: 'METHOD_NOT_ALLOWED' });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'INTERNAL_ERROR';
    res.status(500).json({ error: msg });
  }
}
