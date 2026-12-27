import WorkOrder from '../models/WorkOrder.js';
import Assignment from '../models/Assignment.js';
import Membership from '../models/Membership.js';
import VisitSlot from '../models/VisitSlot.js';
import '../models/User.js';

const HALF_HOUR = 30 * 60_000;
const HOUR = 2 * HALF_HOUR;

// Monday to Sunday of next week
export function nextWeek() {
  const from = new Date();
  from.setHours(0, 0, 0, 0);
  from.setDate(from.getDate() + ((8 - from.getDay()) % 7 || 7));
  const to = new Date(from);
  to.setDate(to.getDate() + 7);
  return { from, to };
}

export async function openOrders(propertyId) {
  const orders = await WorkOrder.find({
    propertyId, urgency: 'normal', status: { $in: ['submitted', 'assigned', 'reopened'] },
  }).limit(20);
  const eligible = [];
  const blocked = [];
  for (const order of orders) {
    const job = await Assignment.findOne({ workOrderId: order._id, active: true });
    const assigned = order.status === 'assigned' ? job : null;
    if (assigned?.estimateRequired && assigned.estimate.status !== 'approved') {
      blocked.push(`${order.title}: estimate not approved yet`);
    } else eligible.push({ order, assigned });
  }
  return { eligible, blocked };
}

export async function skilledVendors(propertyId, jobTypes) {
  const vendors = await Membership.find({ propertyId, role: 'vendor', active: true, skills: { $in: jobTypes } })
    .populate('userId', 'name');
  return vendors.map((v) => ({ vendorId: String(v.userId._id), name: v.userId.name, skills: [...v.skills] }));
}

// Shared areas have no resident windows, so use 10:00 to 17:00 on weekdays
function windowsFor(order, { from, to }) {
  if (order.area === 'unit') return order.accessWindows.filter((w) => w.end > from && w.start < to);
  return [0, 1, 2, 3, 4].map((day) => {
    const start = new Date(from);
    start.setDate(start.getDate() + day);
    start.setHours(10);
    return { start, end: new Date(start.getTime() + 7 * HOUR) };
  });
}

export async function planVisits(propertyId, orderIds, vendorIds) {
  const week = nextWeek();
  const { eligible, blocked } = await openOrders(propertyId);
  const chosen = eligible.filter(({ order }) => orderIds.includes(String(order._id)));
  const taken = new Set();
  const items = [];
  const conflicts = [...blocked];

  for (const { order, assigned } of chosen) {
    const vendors = (await skilledVendors(propertyId, [order.category])).filter(
      (v) => vendorIds.includes(v.vendorId) && (!assigned || String(assigned.vendorId) === v.vendorId)
    );
    let found = null;
    for (const window of windowsFor(order, week)) {
      const first = Math.ceil(Math.max(window.start, week.from, Date.now()) / HALF_HOUR) * HALF_HOUR;
      const last = Math.min(window.end, week.to) - HOUR;
      for (let t = first; t <= last && !found; t += HALF_HOUR) {
        for (const vendor of vendors) {
          const slots = [t, t + HALF_HOUR];
          if (slots.some((s) => taken.has(`${vendor.vendorId}:${s}`))) continue;
          if (await VisitSlot.exists({ vendorId: vendor.vendorId, slot: { $in: slots.map((s) => new Date(s)) } })) continue;
          slots.forEach((s) => taken.add(`${vendor.vendorId}:${s}`));
          found = { orderId: order._id, title: order.title, vendorId: vendor.vendorId, vendorName: vendor.name, start: new Date(t), end: new Date(t + HOUR) };
          break;
        }
      }
      if (found) break;
    }
    if (found) items.push(found);
    else conflicts.push(`${order.title}: ${vendors.length ? 'no free time inside the access windows next week' : 'no suitable vendor'}`);
  }
  return { items, conflicts };
}
