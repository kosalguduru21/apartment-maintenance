import { Router } from 'express';
import Membership from '../models/Membership.js';
import AuditEvent from '../models/AuditEvent.js';
import { requireAuth, requireCsrf } from '../middleware/auth.js';
import { isManager } from '../services/access.js';
import { objectId } from '../services/validation.js';

const router = Router();
router.use(requireAuth);

router.get('/mine', async (req, res) => {
  const memberships = await Membership.find({ userId: req.user._id, active: true })
    .populate('propertyId', 'name')
    .populate('unitId', 'number');
  res.json({ isAdmin: req.user.isAdmin, memberships });
});

router.delete('/:id', requireCsrf, async (req, res) => {
  const membership = await Membership.findById(objectId.parse(req.params.id));
  const allowed =
    membership &&
    (membership.role === 'manager'
      ? req.user.isAdmin
      : await isManager(req.user._id, membership.propertyId));
  if (!allowed) return res.status(403).json({ message: 'Not allowed' });

  membership.active = false;
  await membership.save();
  await AuditEvent.create({
    actorId: req.user._id,
    targetUserId: membership.userId,
    propertyId: membership.propertyId,
    role: membership.role,
    action: 'role_revoked',
  });
  res.json({ message: 'Access removed' });
});

export default router;
