import Session from '../models/Session.js';
import { randomToken, sha256 } from './crypto.js';

export const COOKIE = 'sid';
const LIFETIME = 24 * 60 * 60 * 1000; // 1 day

export const cookieOptions = () => ({
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'lax',
  path: '/',
});

export async function startSession(req, res, userId) {
  // Rotate: remove any session this browser already had
  const old = req.cookies[COOKIE];
  if (old) await Session.deleteOne({ idHash: sha256(old) });

  const id = randomToken();
  const csrfToken = randomToken();
  await Session.create({
    idHash: sha256(id),
    userId,
    csrfToken,
    expiresAt: new Date(Date.now() + LIFETIME),
  });
  res.cookie(COOKIE, id, { ...cookieOptions(), maxAge: LIFETIME });
  return csrfToken;
}
