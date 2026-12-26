import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import User from '../models/User.js';
import Session from '../models/Session.js';
import { createToken, useToken } from '../services/tokens.js';
import { startSession, cookieOptions, COOKIE } from '../services/sessions.js';
import { sendEmail } from '../services/email.js';
import { requireAuth, requireCsrf } from '../middleware/auth.js';

const router = Router();

const limiter = (limit) =>
  rateLimit({
    windowMs: 15 * 60_000,
    limit,
    standardHeaders: true,
    legacyHeaders: false,
    message: { message: 'Too many attempts. Try again later.' },
  });

const email = z.string().trim().toLowerCase().pipe(z.email());
// bcrypt only reads the first 72 bytes, so longer passwords are rejected
const password = z
  .string()
  .min(8, 'Use at least 8 characters')
  .refine((p) => Buffer.byteLength(p) <= 72, 'Password is too long');
const token = z.string().length(64);
const dummyHash = bcrypt.hashSync('not-a-real-password', 12);

router.post('/register', limiter(10), async (req, res) => {
  // strictObject rejects extra fields such as "role"
  const data = z
    .strictObject({ name: z.string().trim().min(2).max(60), email, password })
    .parse(req.body);
  const passwordHash = await bcrypt.hash(data.password, 12);
  let user = await User.findOne({ email: data.email });

  if (user?.emailVerified) {
    await sendEmail(data.email, 'You already have an account', 'Log in, or use "forgot password".');
  } else {
    user ??= new User({ email: data.email });
    user.set({ name: data.name, passwordHash });
    await user.save();
    const value = await createToken(user._id, 'verify', 60);
    await sendEmail(data.email, 'Verify your email', `Your verification token (valid 1 hour):\n\n${value}`);
  }
  // Same reply either way, so nobody can discover who has an account
  res.status(201).json({ message: 'Check your email to continue.' });
});

router.post('/verify-email', limiter(10), async (req, res) => {
  const data = z.strictObject({ token }).parse(req.body);
  const found = await useToken(data.token, 'verify');
  if (!found) return res.status(400).json({ message: 'Invalid or expired token' });
  await User.updateOne({ _id: found.userId }, { emailVerified: true });
  res.json({ message: 'Email verified. You can log in.' });
});

router.post('/login', limiter(10), async (req, res) => {
  const data = z.strictObject({ email, password: z.string().max(200) }).parse(req.body);
  const user = await User.findOne({ email: data.email }).select('+passwordHash');
  const ok = await bcrypt.compare(data.password, user?.passwordHash ?? dummyHash);
  if (!user || !ok) return res.status(401).json({ message: 'Wrong email or password' });
  if (!user.emailVerified) return res.status(403).json({ message: 'Verify your email first' });

  const csrfToken = await startSession(req, res, user._id);
  res.json({ user: { id: user._id, name: user.name, role: user.role }, csrfToken });
});

router.post('/forgot-password', limiter(5), async (req, res) => {
  const data = z.strictObject({ email }).parse(req.body);
  const user = await User.findOne({ email: data.email });
  if (user) {
    const value = await createToken(user._id, 'reset', 15);
    // Not awaited, so the reply looks the same for unknown emails
    sendEmail(user.email, 'Reset your password', `Your reset token (valid 15 minutes):\n\n${value}`)
      .catch((error) => console.error('Reset email failed:', error.message));
  }
  res.json({ message: 'If that account exists, an email has been sent.' });
});

router.post('/reset-password', limiter(10), async (req, res) => {
  const data = z.strictObject({ token, password }).parse(req.body);
  const found = await useToken(data.token, 'reset');
  if (!found) return res.status(400).json({ message: 'Invalid or expired token' });
  await User.updateOne(
    { _id: found.userId },
    { passwordHash: await bcrypt.hash(data.password, 12), emailVerified: true }
  );
  await Session.deleteMany({ userId: found.userId });
  res.json({ message: 'Password changed. Please log in.' });
});

router.get('/me', requireAuth, (req, res) => {
  const { _id, name, email: address, role } = req.user;
  res.json({ user: { id: _id, name, email: address, role }, csrfToken: req.session.csrfToken });
});

router.post('/logout', requireAuth, requireCsrf, async (req, res) => {
  await Session.deleteOne({ _id: req.session._id });
  res.clearCookie(COOKIE, cookieOptions());
  res.json({ message: 'Logged out' });
});

router.post('/change-password', limiter(10), requireAuth, requireCsrf, async (req, res) => {
  const data = z
    .strictObject({ currentPassword: z.string().max(200), newPassword: password })
    .parse(req.body);
  const user = await User.findById(req.user._id).select('+passwordHash');
  if (!(await bcrypt.compare(data.currentPassword, user.passwordHash))) {
    return res.status(400).json({ message: 'Current password is wrong' });
  }
  user.passwordHash = await bcrypt.hash(data.newPassword, 12);
  await user.save();
  await Session.deleteMany({ userId: user._id });
  const csrfToken = await startSession(req, res, user._id);
  res.json({ message: 'Password changed', csrfToken });
});

export default router;
