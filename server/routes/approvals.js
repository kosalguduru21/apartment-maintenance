import { Router } from 'express';
import Assignment from '../models/Assignment.js';
import '../models/WorkOrder.js';
import '../models/Property.js';
import { requireAuth } from '../middleware/auth.js';
import { requireAdmin } from '../middleware/access.js';

const router = Router();

// Only estimates above the manager limit, with no unit or resident details
router.get('/', requireAuth, requireAdmin, async (req, res) => {
  const pending = await Assignment.find({ active: true, 'estimate.status': 'pending' })
    .populate('propertyId', 'name approvalLimit')
    .populate('workOrderId', 'title');
  const approvals = pending
    .filter((a) => a.estimate.amount > a.propertyId.approvalLimit)
    .map((a) => ({
      orderId: a.workOrderId._id, title: a.workOrderId.title, property: a.propertyId.name,
      amount: a.estimate.amount, limit: a.propertyId.approvalLimit, notes: a.estimate.notes,
    }));
  res.json({ approvals });
});

export default router;
