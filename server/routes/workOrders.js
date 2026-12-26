import { Router } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import WorkOrder from '../models/WorkOrder.js';
import Assignment from '../models/Assignment.js';
import VisitSlot from '../models/VisitSlot.js';
import Membership from '../models/Membership.js';
import Property from '../models/Property.js';
import { requireAuth, requireCsrf } from '../middleware/auth.js';
import { membershipsFor, isManager } from '../services/access.js';
import { moveOrder, nextStep } from '../services/workflow.js';
import { HttpError } from '../services/errors.js';
import { objectId } from '../services/validation.js';

const router = Router();
router.use(requireAuth);

const when = z.iso.datetime({ offset: true }).transform((v) => new Date(v));
const accessWindow = z
  .strictObject({ start: when, end: when })
  .refine((w) => w.end > w.start && w.start > new Date(), 'Use a future time, with end after start');

const newOrder = z.strictObject({
  propertyId: objectId,
  area: z.enum(['unit', 'shared']),
  unitId: objectId.optional(),
  title: z.string().trim().min(5).max(100),
  description: z.string().trim().min(10).max(1000),
  category: z.enum(['plumbing', 'electrical', 'carpentry', 'appliance', 'other']),
  urgency: z.enum(['normal', 'emergency']).default('normal'),
  accessWindows: z.array(accessWindow).max(5).default([]),
});

async function roleOn(user, order) {
  const mine = await membershipsFor(user._id, order.propertyId);
  if (mine.some((m) => m.role === 'manager')) return 'manager';
  const resident = mine.some(
    (m) => m.role === 'resident' && (order.area === 'shared' || String(m.unitId) === String(order.unitId))
  );
  if (resident) return 'resident';
  if (mine.some((m) => m.role === 'vendor')) {
    const job = await Assignment.exists({
      workOrderId: order._id,
      vendorId: user._id,
      $or: [{ accessEndsAt: null }, { accessEndsAt: { $gt: new Date() } }],
    });
    if (job) return 'vendor';
  }
  return null;
}

router.post('/', requireCsrf, async (req, res) => {
  const data = newOrder.parse(req.body);
  const homes = (await membershipsFor(req.user._id, data.propertyId)).filter((m) => m.role === 'resident');
  const allowed = data.area === 'shared' ? homes.length : homes.some((m) => String(m.unitId) === data.unitId);
  if (!allowed) throw new HttpError(403, 'Not allowed');
  if (data.area === 'shared') delete data.unitId;
  else if (!data.accessWindows.length) throw new HttpError(400, 'Choose at least one access window');

  const order = await WorkOrder.create({
    ...data,
    reportedBy: req.user._id,
    timeline: [{ by: 'resident', text: 'Request submitted' }],
  });
  const body = { workOrder: order, nextStep: nextStep.submitted };
  if (data.urgency === 'emergency') {
    const property = await Property.findById(data.propertyId);
    body.emergency = {
      message: 'Contact these emergency numbers now. Do not wait for a reply here.',
      contacts: property.emergencyContacts,
    };
  }
  res.status(201).json(body);
});

// Searchable list: ?q=leak&status=submitted
router.get('/', async (req, res) => {
  const query = z
    .object({ q: z.string().max(50).optional(), status: z.string().max(30).optional() })
    .parse(req.query);
  const mine = await Membership.find({ userId: req.user._id, active: true });
  const scopes = mine.flatMap((m) => {
    if (m.role === 'manager') return [{ propertyId: m.propertyId }];
    if (m.role === 'resident') return [{ propertyId: m.propertyId, $or: [{ unitId: m.unitId }, { area: 'shared' }] }];
    return [];
  });
  if (!scopes.length) return res.json({ workOrders: [] });
  const filter = { $or: scopes };
  if (query.status) filter.status = query.status;
  if (query.q) filter.title = new RegExp(query.q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
  res.json({ workOrders: await WorkOrder.find(filter).select('-timeline').sort('-createdAt').limit(100) });
});

router.get('/:id', async (req, res) => {
  const order = await WorkOrder.findById(objectId.parse(req.params.id));
  const role = order && (await roleOn(req.user, order));
  if (!role) throw new HttpError(404, 'Work order not found');

  const filter = { workOrderId: order._id };
  if (role === 'vendor') filter.vendorId = req.user._id;
  else filter.active = true;
  const job = await Assignment.findOne(filter).sort('-createdAt').populate('vendorId', 'name');
  const assignment = job?.toObject() ?? null;
  if (assignment && role === 'resident') delete assignment.estimate;

  res.json({ workOrder: order, assignment, nextStep: nextStep[order.status] });
});

router.post('/:id/assignment', requireCsrf, async (req, res) => {
  const data = z.strictObject({ vendorUserId: objectId, estimateRequired: z.boolean() }).parse(req.body);
  const order = await WorkOrder.findById(objectId.parse(req.params.id));
  if (!order || !(await isManager(req.user._id, order.propertyId))) throw new HttpError(403, 'Not allowed');
  const vendor = await Membership.exists({
    userId: data.vendorUserId, propertyId: order.propertyId, role: 'vendor', active: true,
  });
  if (!vendor) throw new HttpError(400, 'That user is not an approved vendor for this property');

  let assignment;
  await mongoose.connection.transaction(async (session) => {
    await moveOrder(order._id, ['submitted', 'assigned', 'awaiting_approval', 'scheduled', 'reopened'],
      'assigned', 'manager', 'Vendor assigned', session);
    const old = await Assignment.find({ workOrderId: order._id, active: true }).session(session);
    for (const item of old) {
      await VisitSlot.deleteMany({ assignmentId: item._id }, { session });
      item.active = false;
      item.accessEndsAt = new Date();
      await item.save({ session });
    }
    [assignment] = await Assignment.create(
      [{ workOrderId: order._id, propertyId: order.propertyId, vendorId: data.vendorUserId, estimateRequired: data.estimateRequired }],
      { session }
    );
  });
  res.status(201).json({ assignment });
});

router.post('/:id/estimate-decision', requireCsrf, async (req, res) => {
  const { decision } = z.strictObject({ decision: z.enum(['approve', 'reject']) }).parse(req.body);
  const order = await WorkOrder.findById(objectId.parse(req.params.id));
  if (!order) throw new HttpError(404, 'Work order not found');
  const manager = await isManager(req.user._id, order.propertyId);
  if (!manager && !req.user.isAdmin) throw new HttpError(403, 'Not allowed');

  await mongoose.connection.transaction(async (session) => {
    const job = await Assignment.findOne({ workOrderId: order._id, active: true }).session(session);
    if (job?.estimate.status !== 'pending') throw new HttpError(409, 'There is no estimate waiting');
    const { approvalLimit } = await Property.findById(order.propertyId).session(session);
    const above = job.estimate.amount > approvalLimit;
    if (above ? !req.user.isAdmin : !manager) {
      throw new HttpError(403, above ? 'Above the manager limit. The administrator must decide.' : 'Not allowed');
    }
    job.estimate.status = decision === 'approve' ? 'approved' : 'rejected';
    await job.save({ session });
    await moveOrder(order._id, ['awaiting_approval'], 'assigned', above ? 'admin' : 'manager',
      `Estimate ${job.estimate.status}`, session);
  });
  res.json({ message: 'Decision saved' });
});

router.post('/:id/completion-review', requireCsrf, async (req, res) => {
  const data = z.strictObject({ resolved: z.boolean(), comment: z.string().trim().max(500).default('') }).parse(req.body);
  const order = await WorkOrder.findById(objectId.parse(req.params.id));
  if (!order || String(order.reportedBy) !== String(req.user._id) || (await roleOn(req.user, order)) !== 'resident') {
    throw new HttpError(403, 'Only the resident who reported it can review');
  }
  const days = Number(process.env.VENDOR_RETENTION_DAYS) || 30;

  await mongoose.connection.transaction(async (session) => {
    const status = data.resolved ? 'closed' : 'reopened';
    const note = data.resolved ? 'Resident confirmed it is fixed' : 'Resident says it is not fixed';
    await moveOrder(order._id, ['completed'], status, 'resident',
      data.comment ? `${note}: ${data.comment}` : note, session);
    if (data.resolved) {
      await Assignment.updateOne(
        { workOrderId: order._id, active: true },
        { accessEndsAt: new Date(Date.now() + days * 86_400_000) },
        { session }
      );
    }
  });
  res.json({ message: 'Review saved' });
});

export default router;
