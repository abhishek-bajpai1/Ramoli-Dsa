import jwt from 'jsonwebtoken';

const CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

const FIREBASE_PROJECT_ID =
  process.env.FIREBASE_PROJECT_ID ||
  process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ||
  'ramolidsa';

let cachedCerts: Record<string, string> | null = null;
let certsExpiresAt = 0;

async function getGooglePublicCerts(): Promise<Record<string, string>> {
  const now = Date.now();
  if (cachedCerts && now < certsExpiresAt) {
    return cachedCerts;
  }

  const res = await fetch(CERTS_URL);
  if (!res.ok) {
    throw new Error('Failed to fetch Firebase public certificates');
  }
  const cacheControl = res.headers.get('cache-control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
  const maxAgeSec = maxAgeMatch ? Number(maxAgeMatch[1]) : 3600;

  cachedCerts = (await res.json()) as Record<string, string>;
  certsExpiresAt = now + maxAgeSec * 1000;
  return cachedCerts;
}

export interface VerifiedFirebaseUser {
  uid: string;
  email: string;
  name?: string;
}

export async function verifyFirebaseIdToken(token: string): Promise<VerifiedFirebaseUser> {
  const decodedHeader = jwt.decode(token, { complete: true });
  if (!decodedHeader || typeof decodedHeader === 'string' || !decodedHeader.header.kid) {
    throw new Error('Invalid Firebase ID token format');
  }

  const certs = await getGooglePublicCerts();
  const publicCert = certs[decodedHeader.header.kid];
  if (!publicCert) {
    // Force refresh once in case Google rotated keys
    cachedCerts = null;
    const freshCerts = await getGooglePublicCerts();
    if (!freshCerts[decodedHeader.header.kid]) {
      throw new Error('Unknown signing key in Firebase ID token');
    }
  }

  const certToUse = (cachedCerts as Record<string, string>)[decodedHeader.header.kid];
  const payload = jwt.verify(token, certToUse, {
    algorithms: ['RS256'],
    audience: FIREBASE_PROJECT_ID,
    issuer: `https://securetoken.google.com/${FIREBASE_PROJECT_ID}`,
  }) as jwt.JwtPayload;

  if (!payload.sub || typeof payload.email !== 'string') {
    throw new Error('Firebase token missing subject or email');
  }

  return {
    uid: payload.sub,
    email: payload.email.trim().toLowerCase(),
    name: typeof payload.name === 'string' ? payload.name : undefined,
  };
}
