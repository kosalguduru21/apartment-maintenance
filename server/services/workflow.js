import WorkOrder from '../models/WorkOrder.js';
import { HttpError } from './errors.js';

// Changes status only if the order is still in an expected state
export async function moveOrder(orderId, from, to, by, text, session) {
  const order = await WorkOrder.findOneAndUpdate(
    { _id: orderId, status: { $in: from } },
    { status: to, $push: { timeline: { by, text } } },
    { returnDocument: 'after', session }
  );
  if (!order) throw new HttpError(409, 'That action is not possible in the current status');
  return order;
}

export const nextStep = {
  submitted: 'Manager will review and assign a vendor',
  assigned: 'Vendor will send an estimate or propose a visit',
  awaiting_approval: 'Manager will decide on the estimate',
  scheduled: 'Vendor will visit at the confirmed time',
  in_progress: 'Vendor is doing the work',
  completed: 'Resident will confirm whether it is fixed',
  closed: 'Nothing more to do',
  reopened: 'Manager will review the reopened case',
};
