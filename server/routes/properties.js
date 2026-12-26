import { Router } from 'express';
import { z } from 'zod';
import Property from '../models/Property.js';
import Unit from '../models/Unit.js';
import Membership from '../models/Membership.js';
import AuditEvent from '../models/AuditEvent.js';
import { requireAuth, requireCsrf } from '../middleware/auth.js';
import { requireAdmin, requireManager } from '../middleware/access.js';
import { membershipsFor } from '../services/access.js';
import { objectId } from '../services/validation.js';

const router = Router();
router.use(requireAuth);

router.post('/', requireCsrf, requireAdmin, async (req, res) => {
  const data = z
    .strictObject({ name: z.string().trim().min(2).max(80), address: z.string().trim().min(5).max(200) })
    .parse(req.body);
  res.status(201).json({ property: await Property.create(data) });
});

router.get('/', async (req, res) => {
  const mine = await Membership.find({ userId: req.user._id, active: true });
  const filter = req.user.isAdmin ? {} : { _id: { $in: mine.map((m) => m.propertyId) } };
  res.json({ properties: await Property.find(filter).sort('name') });
});

router.post('/:propertyId/units', requireCsrf, requireManager, async (req, res) => {
  const data = z.strictObject({ number: z.string().trim().min(1).max(20) }).parse(req.body);
  const { propertyId } = req.params;
  if (await Unit.exists({ propertyId, number: data.number })) {
    return res.status(409).json({ message: 'That unit already exists' });
  }
  res.status(201).json({ unit: await Unit.create({ propertyId, number: data.number }) });
});

router.get('/:propertyId/units', async (req, res) => {
  const propertyId = objectId.parse(req.params.propertyId);
  const mine = await membershipsFor(req.user._id, propertyId);
  const filter = { propertyId };
  if (!mine.some((m) => m.role === 'manager')) {
    const own = mine.filter((m) => m.role === 'resident').map((m) => m.unitId);
    if (!own.length) return res.status(403).json({ message: 'Not allowed' });
    filter._id = { $in: own };
  }
  res.json({ units: await Unit.find(filter).sort('number') });
});

router.get('/:propertyId/members', requireManager, async (req, res) => {
  const members = await Membership.find({ propertyId: req.params.propertyId, active: true })
    .populate('userId', 'name email')
    .populate('unitId', 'number');
  res.json({ members });
});

router.get('/:propertyId/audit', requireManager, async (req, res) => {
  const events = await AuditEvent.find({ propertyId: req.params.propertyId }).sort('-createdAt').limit(100);
  res.json({ events });
});

export default router;
