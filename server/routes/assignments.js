import { Router } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import Assignment from '../models/Assignment.js';
import VisitSlot from '../models/VisitSlot.js';
import WorkOrder from '../models/WorkOrder.js';
import Membership from '../models/Membership.js';
import '../models/Unit.js';
import { requireAuth, requireCsrf } from '../middleware/auth.js';
import { moveOrder } from '../services/workflow.js';
import { HttpError } from '../services/errors.js';
import { objectId } from '../services/validation.js';

const router = Router();
router.use(requireAuth);

const HALF_HOUR = 30 * 60_000;
const when = z.iso
  .datetime({ offset: true })
  .transform((v) => new Date(v))
  .refine((d) => d.getTime() % HALF_HOUR === 0, 'Use a time ending in :00 or :30');

const progress = z.discriminatedUnion('action', [
  z.strictObject({ action: z.literal('estimate'), amount: z.number().positive().max(10_000_000), notes: z.string().trim().min(5).max(500) }),
  z.strictObject({ action: z.literal('propose_visit'), start: when, end: when }),
  z.strictObject({ action: z.literal('start') }),
  z.strictObject({ action: z.literal('complete'), notes: z.string().trim().min(10).max(1000) }),
]);

router.get('/mine', async (req, res) => {
  const vendorAt = await Membership.find({ userId: req.user._id, role: 'vendor', active: true });
  const assignments = await Assignment.find({
    vendorId: req.user._id,
    propertyId: { $in: vendorAt.map((m) => m.propertyId) },
    $or: [{ accessEndsAt: null }, { accessEndsAt: { $gt: new Date() } }],
  })
    .populate({ path: 'workOrderId', select: 'title description status area unitId accessWindows urgency', populate: { path: 'unitId', select: 'number' } })
    .sort('-createdAt');
  res.json({ assignments });
});

router.patch('/:id/progress', requireCsrf, async (req, res) => {
  const data = progress.parse(req.body);
  const id = objectId.parse(req.params.id);
  let result;

  await mongoose.connection.transaction(async (session) => {
    const job = await Assignment.findOne({ _id: id, vendorId: req.user._id, active: true }).session(session);
    const approved = job && (await Membership.exists({
      userId: req.user._id, propertyId: job.propertyId, role: 'vendor', active: true,
    }).session(session));
    if (!approved) throw new HttpError(403, 'Not allowed');
    const orderId = job.workOrderId;

    if (data.action === 'estimate') {
      if (job.estimate.status === 'approved') throw new HttpError(409, 'Estimate already approved');
      job.estimate = { amount: data.amount, notes: data.notes, status: 'pending' };
      await moveOrder(orderId, ['assigned'], 'awaiting_approval', 'vendor', 'Estimate sent', session);
    }

    if (data.action === 'propose_visit') {
      const { start, end } = data;
      if (start <= new Date() || end <= start || end - start > 16 * HALF_HOUR) {
        throw new HttpError(400, 'Choose a future visit of up to 8 hours');
      }
      if (job.estimateRequired && job.estimate.status !== 'approved') {
        throw new HttpError(409, 'The estimate must be approved first');
      }
      const order = await WorkOrder.findById(orderId).session(session);
      const fits = order.area === 'shared' || order.accessWindows.some((w) => start >= w.start && end <= w.end);
      if (!fits) throw new HttpError(409, 'That time is outside the resident access windows');

      await VisitSlot.deleteMany({ assignmentId: job._id }, { session });
      const slots = [];
      for (let t = start.getTime(); t < end.getTime(); t += HALF_HOUR) {
        slots.push({ vendorId: job.vendorId, slot: new Date(t), assignmentId: job._id });
      }
      await VisitSlot.insertMany(slots, { session }); // fails if the vendor is busy
      job.visit = { start, end };
      await moveOrder(orderId, ['assigned', 'scheduled'], 'scheduled', 'vendor', 'Visit time confirmed', session);
    }

    if (data.action === 'start') {
      await moveOrder(orderId, ['scheduled'], 'in_progress', 'vendor', 'Work started', session);
    }

    if (data.action === 'complete') {
      job.completionNotes = data.notes;
      await VisitSlot.deleteMany({ assignmentId: job._id }, { session });
      await moveOrder(orderId, ['in_progress'], 'completed', 'vendor', 'Work completed', session);
    }

    await job.save({ session });
    result = job;
  });
  res.json({ assignment: result });
});

export default router;
