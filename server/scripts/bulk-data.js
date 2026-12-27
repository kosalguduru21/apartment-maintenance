import 'dotenv/config';
import mongoose from 'mongoose';
import Property from '../models/Property.js';
import Membership from '../models/Membership.js';
import WorkOrder from '../models/WorkOrder.js';
import Assignment from '../models/Assignment.js';
import VisitSlot from '../models/VisitSlot.js';
import { nextWeek } from '../services/scheduling.js';

const MARK = 'Sample data:';
const statuses = ['submitted', 'assigned', 'awaiting_approval', 'scheduled', 'in_progress', 'completed', 'closed', 'reopened'];
const problems = [
  ['plumbing', 'Tap dripping'], ['electrical', 'Light not working'], ['carpentry', 'Door hinge loose'],
  ['appliance', 'Water heater fault'], ['other', 'Window latch broken'], ['plumbing', 'Drain blocked'],
  ['electrical', 'Socket sparking once'], ['carpentry', 'Cupboard shelf broken'], ['appliance', 'Exhaust fan noisy'],
  ['other', 'Wall paint peeling'], ['plumbing', 'Flush not working'], ['electrical', 'Fan regulator faulty'],
  ['carpentry', 'Drawer stuck'], ['appliance', 'Intercom silent'], ['other', 'Floor tile cracked'],
  ['plumbing', 'Low water pressure in kitchen'], ['electrical', 'Doorbell dead'], ['carpentry', 'Window frame gap'],
  ['appliance', 'Chimney not pulling'], ['other', 'Mosquito mesh torn'],
];
const remove = process.argv.includes('--remove');

// Two weeks ahead or later, one separate hour for each booked job
const slotTime = (n) => { const d = nextWeek().from; d.setDate(d.getDate() + 7 + Math.floor(n / 7)); d.setHours(9 + (n % 7)); return d; };

async function clear(propertyId) {
  const orders = await WorkOrder.find({ propertyId, description: new RegExp(`^${MARK}`) }).distinct('_id');
  const jobs = await Assignment.find({ workOrderId: { $in: orders } }).distinct('_id');
  await VisitSlot.deleteMany({ assignmentId: { $in: jobs } });
  await Assignment.deleteMany({ _id: { $in: jobs } });
  await WorkOrder.deleteMany({ _id: { $in: orders } });
  return orders.length;
}

async function fill(property) {
  const propertyId = property._id;
  const homes = await Membership.find({ propertyId, role: 'resident', active: true });
  const vendor = await Membership.findOne({ propertyId, role: 'vendor', active: true });
  if (!homes.length || !vendor) return console.log(`${property.name}: needs a resident and a vendor first.`);
  await clear(propertyId); // running again never makes duplicates

  for (const [i, [category, name]] of problems.entries()) {
    const status = statuses[i % statuses.length];
    const home = homes[i % homes.length];
    const assigned = status !== 'submitted';
    const visited = ['scheduled', 'in_progress', 'completed', 'closed', 'reopened'].includes(status);
    const start = slotTime(i);
    const end = new Date(start.getTime() + 60 * 60_000);
    const order = await WorkOrder.create({
      propertyId, unitId: home.unitId, reportedBy: home.userId, area: 'unit', category, status,
      title: name, description: `${MARK} ${name.toLowerCase()} in the flat.`,
      accessWindows: [{ start, end: new Date(start.getTime() + 2 * 60 * 60_000) }],
      timeline: [{ by: 'resident', text: 'Request submitted' }, ...(assigned ? [{ by: 'manager', text: 'Vendor assigned' }] : [])],
    });
    if (!assigned) continue;
    const job = await Assignment.create({
      workOrderId: order._id, propertyId, vendorId: vendor.userId,
      estimateRequired: status === 'awaiting_approval',
      estimate: status === 'awaiting_approval' ? { amount: 900, notes: 'Parts and labour', status: 'pending' } : undefined,
      visit: visited ? { start, end } : undefined,
      completionNotes: ['completed', 'closed', 'reopened'].includes(status) ? 'Repaired and tested.' : undefined,
      accessEndsAt: status === 'closed' ? new Date(Date.now() + 30 * 86_400_000) : null,
    });
    if (status === 'scheduled' || status === 'in_progress') {
      await VisitSlot.insertMany([0, 30].map((m) => ({
        vendorId: vendor.userId, slot: new Date(start.getTime() + m * 60_000), assignmentId: job._id,
      })));
    }
  }
  console.log(`${property.name}: 20 sample requests added.`);
}

try {
  await mongoose.connect(process.env.MONGODB_URI);
  for (const property of await Property.find({ name: { $in: ['Green Meadows', 'Seed Towers'] } })) {
    if (remove) console.log(`${property.name}: removed ${await clear(property._id)}`);
    else await fill(property);
  }
} catch (error) {
  console.error(error.message);
} finally {
  await mongoose.disconnect();
}
