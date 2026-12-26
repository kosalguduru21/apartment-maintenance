import { Router } from 'express';
import { z } from 'zod';
import Property from '../models/Property.js';
import Notice from '../models/Notice.js';
import { requireAuth, requireCsrf } from '../middleware/auth.js';
import { requireAdmin, requireManager } from '../middleware/access.js';
import { objectId } from '../services/validation.js';

const router = Router();
const contacts = z
  .array(z.strictObject({ label: z.string().trim().min(2).max(40), value: z.string().trim().min(3).max(80) }))
  .max(5);

// Public
router.get('/community-info', async (req, res) => {
  const communities = await Property.find({ published: true }).select(
    'name address officeHours contacts emergencyContacts -_id'
  );
  res.json({ communities });
});

router.get('/notices', async (req, res) => {
  const notices = await Notice.find({ public: true })
    .select('title body createdAt propertyId -_id')
    .populate('propertyId', 'name -_id')
    .sort('-createdAt')
    .limit(50);
  res.json({ notices });
});

// Protected
router.put('/properties/:propertyId/info', requireAuth, requireCsrf, requireManager, async (req, res) => {
  const data = z
    .strictObject({
      officeHours: z.string().trim().min(3).max(100),
      contacts,
      emergencyContacts: contacts.min(1),
      published: z.boolean(),
    })
    .parse(req.body);
  await Property.updateOne({ _id: req.params.propertyId }, data);
  res.json({ message: 'Community information saved' });
});

router.post('/properties/:propertyId/notices', requireAuth, requireCsrf, requireManager, async (req, res) => {
  const data = z
    .strictObject({ title: z.string().trim().min(3).max(100), body: z.string().trim().min(3).max(1000), public: z.boolean() })
    .parse(req.body);
  res.status(201).json({ notice: await Notice.create({ ...data, propertyId: req.params.propertyId }) });
});

router.put('/properties/:propertyId/approval-limit', requireAuth, requireCsrf, requireAdmin, async (req, res) => {
  const { approvalLimit } = z.strictObject({ approvalLimit: z.number().min(0).max(10_000_000) }).parse(req.body);
  const result = await Property.updateOne({ _id: objectId.parse(req.params.propertyId) }, { approvalLimit });
  if (!result.matchedCount) return res.status(404).json({ message: 'Property not found' });
  res.json({ message: 'Approval limit saved' });
});

export default router;
