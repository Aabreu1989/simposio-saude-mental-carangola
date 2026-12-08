import type { IncomingMessage, ServerResponse } from 'http';
import crypto from 'crypto';

interface ExtendedRequest extends IncomingMessage {
  body?: unknown;
  query?: Record<string, unknown>;
}

interface ExtendedResponse extends ServerResponse {
  status: (statusCode: number) => ExtendedResponse;
  json: (data: unknown) => void;
}

const RATE_WINDOW_MS = 10 * 60 * 1000; // 10 minutes
const MAX_REQUESTS_PER_WINDOW = 20;
const rateBuckets = new Map<string, { count: number; resetAt: number }>();

const b64url = (input: string | Buffer): string =>
  Buffer.from(input).toString('base64').replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');

function getClientIp(req: ExtendedRequest): string {
  const xff = req.headers['x-forwarded-for'];
  if (typeof xff === 'string' && xff.trim()) {
    return xff.split(',')[0].trim();
  }
  if (Array.isArray(xff) && xff.length > 0) {
    return String(xff[0]).split(',')[0].trim();
  }
  return req.socket?.remoteAddress || 'unknown';
}

function checkRateLimit(ip: string): boolean {
  const now = Date.now();
  const bucket = rateBuckets.get(ip);
  if (!bucket || now >= bucket.resetAt) {
    rateBuckets.set(ip, { count: 1, resetAt: now + RATE_WINDOW_MS });
    return true;
  }
  if (bucket.count >= MAX_REQUESTS_PER_WINDOW) {
    return false;
  }
  bucket.count += 1;
  return true;
}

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

interface FirestoreDoc {
  name: string;
  fields?: {
    cpf?: { stringValue?: string };
    code?: { stringValue?: string };
    status?: { stringValue?: string };
    certificateIssued?: { booleanValue?: boolean };
  };
}

/**
 * LGPD-safe server-side CPF -> Participant Code resolver.
 * Never returns PII (no name, email, phone, or CPF). Only returns the public non-PII
 * participant code so the client can query /certificate_permissions/{code} as the sole
 * authoritative certificate eligibility gate.
 */
export default async function handler(req: ExtendedRequest, res: ExtendedResponse): Promise<void> {
  res.setHeader('Cache-Control', 'no-store, max-age=0');

  if (req.method !== 'POST') {
    res.status(405).json({ error: 'METHOD_NOT_ALLOWED' });
    return;
  }

  const clientIp = getClientIp(req);
  if (!checkRateLimit(clientIp)) {
    res.status(429).json({
      found: false,
      errorCode: 'RATE_LIMITED',
      error: 'Muitas tentativas seguidas. Aguarde alguns minutos e tente novamente.'
    });
    return;
  }

  try {
    const body = await readJsonBody(req);
    const rawCpf = String(body.cpf || '');
    const cleanCpf = rawCpf.replace(/\D/g, '');

    if (cleanCpf.length !== 11 || /^(\d)\1{10}$/.test(cleanCpf)) {
      res.status(400).json({
        found: false,
        errorCode: 'INVALID_CPF',
        error: 'Informe um CPF válido com 11 dígitos.'
      });
      return;
    }

    const { token, projectId, databaseId } = await getFirestoreToken();
    const baseUrl = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/${databaseId}/documents/registrations`;

    let pageToken = '';
    let bestMatch: { code: string; rank: number } | null = null;

    while (true) {
      const url = pageToken
        ? `${baseUrl}?pageSize=300&mask.fieldPaths=cpf&mask.fieldPaths=code&mask.fieldPaths=status&mask.fieldPaths=certificateIssued&pageToken=${encodeURIComponent(pageToken)}`
        : `${baseUrl}?pageSize=300&mask.fieldPaths=cpf&mask.fieldPaths=code&mask.fieldPaths=status&mask.fieldPaths=certificateIssued`;

      const resp = await fetch(url, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (!resp.ok) {
        res.status(502).json({ found: false, errorCode: 'LOOKUP_UNAVAILABLE' });
        return;
      }

      const data = (await resp.json()) as {
        documents?: FirestoreDoc[];
        nextPageToken?: string;
      };

      for (const doc of data.documents || []) {
        const docCpf = String(doc.fields?.cpf?.stringValue || '').replace(/\D/g, '');
        if (docCpf !== cleanCpf) continue;

        const code = String(doc.fields?.code?.stringValue || '').trim().toUpperCase();
        if (!code) continue;

        const status = String(doc.fields?.status?.stringValue || '');
        const certIssued = Boolean(doc.fields?.certificateIssued?.booleanValue);
        const rank = status === 'presente' && certIssued ? 3 : status === 'presente' ? 2 : 1;

        if (!bestMatch || rank > bestMatch.rank) {
          bestMatch = { code, rank };
        }
      }

      if (!data.nextPageToken || bestMatch?.rank === 3) {
        break;
      }
      pageToken = data.nextPageToken;
    }

    if (!bestMatch) {
      res.status(404).json({ found: false });
      return;
    }

    // Return ONLY the public non-PII code; eligibility & display data come from /certificate_permissions/{code}
    res.status(200).json({ found: true, code: bestMatch.code });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'INTERNAL_ERROR';
    res.status(500).json({ found: false, error: msg });
  }
}
