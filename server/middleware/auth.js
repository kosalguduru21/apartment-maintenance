import Session from '../models/Session.js';
import User from '../models/User.js';
import { sha256 } from '../services/crypto.js';
import { COOKIE } from '../services/sessions.js';

// Blocks changes sent from another website (Postman sends no Origin header)
export function checkOrigin(req, res, next) {
  const safe = ['GET', 'HEAD', 'OPTIONS'].includes(req.method);
  const origin = req.get('origin');
  if (!safe && origin && origin !== process.env.CLIENT_URL) {
    return res.status(403).json({ message: 'Origin not allowed' });
  }
  next();
}

export async function requireAuth(req, res, next) {
  const id = req.cookies[COOKIE];
  const session = id && (await Session.findOne({ idHash: sha256(id), expiresAt: { $gt: new Date() } }));
  const user = session && (await User.findById(session.userId));
  if (!user) return res.status(401).json({ message: 'Please log in' });
  req.user = user;
  req.session = session;
  next();
}

export function requireCsrf(req, res, next) {
  if (req.get('x-csrf-token') !== req.session.csrfToken) {
    return res.status(403).json({ message: 'Invalid CSRF token' });
  }
  next();
}
