import { it, expect, vi } from 'vitest';
import { generateKeyPairSync } from 'node:crypto';
import jwt from 'jsonwebtoken';
const config = vi.hoisted(() => ({ JAAS_APP_ID: 'vpaas-magic-cookie-test', JAAS_KEY_ID: 'test-key', JAAS_PRIVATE_KEY: '' }));
vi.mock('../config/env.js', () => ({ env: config }));
import { generateJaasToken, requireJaasConfiguration } from '../utils/jaasToken.js';
it('limits JaaS tokens to the meeting room and gives moderator access only to the host', () => {
 const keys = generateKeyPairSync('rsa', { modulusLength: 2048 });
 config.JAAS_PRIVATE_KEY = keys.privateKey.export({ format: 'pem', type: 'pkcs8' }).toString();
 const user = { id: 'member', firstName: 'Team', lastName: 'Member', email: 'team@example.com' };
 for (const isHost of [false, true]) {
  const result = generateJaasToken({ roomName: 'cliently-room', user: { ...user, isHost } });
  const payload = jwt.verify(result.token!, keys.publicKey, { algorithms: ['RS256'] }) as any;
  expect(payload.room).toBe('cliently-room');
  expect(payload.context.user.moderator).toBe(isHost ? 'true' : 'false');
  expect(payload.exp).toBeLessThanOrEqual(Math.floor(Date.now() / 1000) + 14400);
 }
});

it('reports missing provider configuration instead of using public Jitsi', () => {
 config.JAAS_PRIVATE_KEY = '';
 expect(() => requireJaasConfiguration()).toThrow('Video meetings are not configured');
});
