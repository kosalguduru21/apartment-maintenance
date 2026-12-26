import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import mongoose from 'mongoose';
import { z } from 'zod';
import Invitation from '../models/Invitation.js';
import Membership from '../models/Membership.js';
import Property from '../models/Property.js';
import Unit from '../models/Unit.js';
import AuditEvent from '../models/AuditEvent.js';
import { requireAuth, requireCsrf } from '../middleware/auth.js';
import { isManager } from '../services/access.js';
import { randomToken, sha256 } from '../services/crypto.js';
import { sendEmail } from '../services/email.js';
import { objectId } from '../services/validation.js';

const router = Router();
router.use(rateLimit({ windowMs: 15 * 60_000, limit: 30 }), requireAuth, requireCsrf);

router.post('/', async (req, res) => {
  const data = z
    .strictObject({
      email: z.string().trim().toLowerCase().pipe(z.email()),
      role: z.enum(['resident', 'manager', 'vendor']),
      propertyId: objectId,
      unitId: objectId.optional(),
    })
    .parse(req.body);

  // Admin invites managers. A property's manager invites residents and vendors.
  const allowed =
    data.role === 'manager' ? req.user.isAdmin : await isManager(req.user._id, data.propertyId);
  if (!allowed) return res.status(403).json({ message: 'Not allowed' });

  if (!(await Property.exists({ _id: data.propertyId }))) {
    return res.status(404).json({ message: 'Property not found' });
  }
  if (data.role === 'resident') {
    const unit = data.unitId && (await Unit.exists({ _id: data.unitId, propertyId: data.propertyId }));
    if (!unit) return res.status(400).json({ message: 'Choose a unit in this property' });
  } else if (data.unitId) {
    return res.status(400).json({ message: 'Only residents are invited to a unit' });
  }

  const token = randomToken();
  const invitation = await Invitation.create({
    ...data,
    tokenHash: sha256(token),
    invitedBy: req.user._id,
    expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60_000),
  });
  await sendEmail(
    data.email,
    'You are invited',
    `Register or log in with this email, then accept your ${data.role} invitation.\n\nInvitation token (valid 7 days):\n\n${token}`
  );
  res.status(201).json({ message: 'Invitation sent', invitationId: invitation._id });
});

router.post('/accept', async (req, res) => {
  const { token } = z.strictObject({ token: z.string().length(64) }).parse(req.body);
  let accepted = false;

  // All three writes succeed together or not at all
  await mongoose.connection.transaction(async (session) => {
    accepted = false;
    const invite = await Invitation.findOneAndUpdate(
      { tokenHash: sha256(token), email: req.user.email, acceptedAt: null, expiresAt: { $gt: new Date() } },
      { acceptedAt: new Date() },
      { session }
    );
    if (!invite) return;
    const { propertyId, unitId, role } = invite;
    await Membership.updateOne(
      { userId: req.user._id, propertyId, unitId, role },
      { active: true },
      { upsert: true, session }
    );
    await AuditEvent.create(
      [{ actorId: invite.invitedBy, targetUserId: req.user._id, propertyId, role, action: 'role_granted' }],
      { session }
    );
    accepted = true;
  });

  if (!accepted) return res.status(400).json({ message: 'Invalid or expired invitation' });
  res.json({ message: 'Invitation accepted' });
});

export default router;
