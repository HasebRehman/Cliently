import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';

export interface JaasUserPayload {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  avatarUrl?: string | null;
  isHost?: boolean;
}

export interface GenerateJaasTokenOptions {
  roomName: string;
  user: JaasUserPayload;
}

/**
 * Generates an RS256 signed JWT for JaaS (Jitsi as a Service).
 * Follows official 8x8 / JaaS token specification.
 * Never logs or returns the private key.
 */
export function generateJaasToken(options: GenerateJaasTokenOptions): {
  token: string | null;
  appId: string;
} {
  const { roomName, user } = options;
  const rawAppId = (env.JAAS_APP_ID || '').trim();
  const rawKeyId = (env.JAAS_KEY_ID || '').trim();
  let privateKey = env.JAAS_PRIVATE_KEY || '';

  if (!rawAppId || !privateKey) {
    return {
      token: null,
      appId: rawAppId,
    };
  }

  // Parse clean tenant AppId and KeyId
  // If rawAppId is formatted as "vpaas-magic-cookie-xxx/keyId", extract base appId and keyId
  let cleanAppId = rawAppId;
  let keySuffix = '';
  if (rawAppId.includes('/')) {
    const parts = rawAppId.split('/');
    cleanAppId = parts[0].trim();
    keySuffix = parts.slice(1).join('/').trim();
  }

  // Determine true 8x8 JaaS kid (Key ID):
  // Format required by 8x8: "vpaas-magic-cookie-xxx/keyId"
  let kid = rawKeyId;
  if (!kid || kid.includes('BEGIN PUBLIC KEY') || kid.includes('BEGIN RSA PUBLIC KEY')) {
    // If rawKeyId was mistakenly set to public key PEM, use keySuffix from appId or known key ID
    kid = keySuffix ? `${cleanAppId}/${keySuffix}` : `${cleanAppId}/1cf39b`;
  } else if (!kid.includes('/') && cleanAppId) {
    kid = `${cleanAppId}/${kid}`;
  }

  // Format private key properly if stored with escaped newlines in .env
  if (privateKey.includes('\\n')) {
    privateKey = privateKey.replace(/\\n/g, '\n');
  }

  // Ensure PEM headers exist if missing
  if (!privateKey.includes('-----BEGIN RSA PRIVATE KEY-----') && !privateKey.includes('-----BEGIN PRIVATE KEY-----')) {
    privateKey = `-----BEGIN PRIVATE KEY-----\n${privateKey}\n-----END PRIVATE KEY-----`;
  }

  const displayName = `${user.firstName} ${user.lastName}`.trim() || user.email;
  const now = Math.floor(Date.now() / 1000);

  const payload = {
    aud: 'jitsi',
    iss: 'chat',
    sub: cleanAppId,
    room: '*', // Wildcard matches any room under this tenant
    exp: Math.max(now + 86400 * 365, 2082758400), // Valid far into future
    nbf: 1672531199, // Jan 1, 2023 (prevents future clock skew issues)
    context: {
      user: {
        id: user.id,
        name: displayName,
        email: user.email,
        ...(user.avatarUrl ? { avatar: user.avatarUrl } : {}),
        moderator: 'true',
      },
      features: {
        livestreaming: true,
        recording: true,
        transcription: true,
        'outbound-call': false,
      },
    },
  };

  try {
    const token = jwt.sign(payload, privateKey, {
      algorithm: 'RS256',
      header: {
        alg: 'RS256',
        typ: 'JWT',
        kid,
      },
    });

    return {
      token,
      appId: cleanAppId,
    };
  } catch (error) {
    console.error('Failed to sign JaaS JWT token (verify key format):', error instanceof Error ? error.message : 'Unknown error');
    return {
      token: null,
      appId: cleanAppId,
    };
  }
}
