import 'dotenv/config';
import mongoose from 'mongoose';
import Property from '../models/Property.js';
import Membership from '../models/Membership.js';
import WorkOrder from '../models/WorkOrder.js';
import Assignment from '../models/Assignment.js';
import VisitSlot from '../models/VisitSlot.js';
import CaseVector from '../models/CaseVector.js';
import { nextWeek } from '../services/scheduling.js';
import '../models/User.js';

// [status, category, days ago, title, description]  listed in a mixed order on purpose
const rows = [
  ['closed', 'plumbing', 21, 'Kitchen tap dripping', 'The kitchen tap drips all night.'],
  ['scheduled', 'electrical', 6, 'Bedroom light flickering', 'The bedroom light flickers when switched on.'],
  ['submitted', 'plumbing', 1, 'Low water pressure', 'The shared pipe is giving very low water pressure.'],
  ['completed', 'appliance', 9, 'Exhaust fan noisy', 'The kitchen exhaust fan makes a grinding noise.'],
  ['in_progress', 'plumbing', 4, 'Bathroom drain blocked', 'Water collects on the bathroom floor.'],
  ['closed', 'electrical', 18, 'Doorbell not ringing', 'The doorbell makes no sound.'],
  ['awaiting_approval', 'appliance', 5, 'Water heater not heating', 'The water stays cold after thirty minutes.'],
  ['reopened', 'plumbing', 12, 'Flush tank leaking', 'Water keeps running into the bowl.'],
  ['assigned', 'electrical', 3, 'Balcony socket dead', 'No power at the balcony socket.'],
  ['submitted', 'plumbing', 0, 'Weak flow from shared pipe', 'Water flow from the shared pipe has become very weak.'],
  ['closed', 'appliance', 27, 'Chimney filter fault', 'The chimney is not pulling smoke.'],
  ['scheduled', 'plumbing', 7, 'Damp patch on ceiling', 'A damp patch is spreading on the bathroom ceiling.'],
  ['completed', 'electrical', 8, 'Stairwell switch loose', 'The switch near the stairs is loose.'],
  ['assigned', 'appliance', 2, 'Intercom handset silent', 'No sound from the intercom handset.'],
  ['closed', 'plumbing', 15, 'Wash basin leaking', 'The pipe under the basin leaks.'],
  ['in_progress', 'electrical', 5, 'Fan regulator faulty', 'The fan runs only at full speed.'],
  ['submitted', 'carpentry', 2, 'Wardrobe door loose', 'The wardrobe door hinge has come loose.'],
  ['awaiting_approval', 'electrical', 6, 'Meter box cover broken', 'The corridor meter box cover is cracked.'],
  ['reopened', 'appliance', 14, 'Geyser switch trips', 'The breaker trips when the geyser is on.'],
  ['closed', 'electrical', 24, 'Corridor lamp fused', 'The lamp outside the flat is not working.'],
  ['scheduled', 'appliance', 4, 'Cooktop igniter weak', 'The built-in cooktop takes many tries to light.'],
  ['completed', 'plumbing', 10, 'Shower head blocked', 'Very little water comes from the shower.'],
  ['in_progress', 'appliance', 3, 'Lift call button stuck', 'The lift button on this floor stays pressed.'],
  ['assigned', 'plumbing', 1, 'Balcony drain overflowing', 'Rain water overflows from the balcony drain.'],
];
const history = [
  ['manager', 'Vendor assigned'], ['vendor', 'Visit time confirmed'], ['vendor', 'Work started'],
  ['vendor', 'Work completed'],
];
const reached = { submitted: 0, assigned: 1, awaiting_approval: 1, scheduled: 2, in_progress: 3, completed: 4, closed: 4, reopened: 4 };
const booked = ['scheduled', 'in_progress'];
const DAY = 86_400_000;
const at = (days, hour) => { const d = nextWeek().from; d.setDate(d.getDate() + days); d.setHours(hour); return d; };

try {
  await mongoose.connect(process.env.MONGODB_URI);
  const property = await Property.findOne({ name: 'Seed Towers' });
  if (!property) throw new Error('Run "node scripts/seed.js" first.');
  const propertyId = property._id;
  const homes = await Membership.find({ propertyId, role: 'resident', active: true });
  const vendors = await Membership.find({ propertyId, role: 'vendor', active: true });
  const vendorFor = (category) => vendors.find((v) => v.skills.includes(category));
  if (!homes.length || !vendorFor('plumbing') || !vendorFor('electrical')) {
    throw new Error('Run seed.js and more-data.js first.');
  }

  // Only Seed Towers requests are removed
  const jobs = await Assignment.find({ propertyId }).distinct('_id');
  await VisitSlot.deleteMany({ assignmentId: { $in: jobs } });
  await Assignment.deleteMany({ propertyId });
  await WorkOrder.deleteMany({ propertyId });
  await CaseVector.deleteMany({ propertyId });

  for (const [i, [status, category, daysAgo, title, description]] of rows.entries()) {
    const home = homes[i % homes.length];
    const created = new Date(Date.now() - daysAgo * DAY - (i + 1) * 17 * 60_000);
    const step = reached[status];
    const events = [['resident', 'Request submitted'], ...history.slice(0, step)];
    if (status === 'awaiting_approval') events.push(['vendor', 'Estimate sent']);
    if (status === 'closed') events.push(['resident', 'Resident confirmed it is fixed']);
    if (status === 'reopened') events.push(['resident', 'Resident says it is not fixed']);
    const gap = (Date.now() - created) / (events.length + 1);
    const timeline = events.map(([by, text], n) => ({ by, text, at: new Date(created.getTime() + n * gap) }));

    // Booked jobs get their own hour two weeks ahead; open jobs are free next week
    const start = booked.includes(status) ? at(7 + (i % 5), 9 + (i % 7))
      : step >= 2 ? new Date(created.getTime() + DAY) : at(2, 10);
    const end = new Date(start.getTime() + 60 * 60_000);
    const [order] = await WorkOrder.create([{
      propertyId, unitId: home.unitId, reportedBy: home.userId, area: 'unit', category, title, description, status,
      timeline, accessWindows: [{ start, end: new Date(start.getTime() + 5 * 60 * 60_000) }],
      createdAt: created, updatedAt: timeline.at(-1).at,
    }], { timestamps: false });
    if (status === 'submitted') continue;

    const vendorId = vendorFor(category).userId;
    const [job] = await Assignment.create([{
      workOrderId: order._id, propertyId, vendorId,
      estimateRequired: status === 'awaiting_approval',
      estimate: status === 'awaiting_approval' ? { amount: 800 + i * 50, notes: 'Parts and labour', status: 'pending' } : undefined,
      visit: step >= 2 ? { start, end } : undefined,
      completionNotes: step >= 4 ? 'Repaired and tested on site.' : undefined,
      accessEndsAt: status === 'closed' ? new Date(Date.now() + 30 * DAY) : null,
      createdAt: created, updatedAt: timeline.at(-1).at,
    }], { timestamps: false });
    if (booked.includes(status)) {
      await VisitSlot.insertMany([0, 30].map((m) => ({
        vendorId, slot: new Date(start.getTime() + m * 60_000), assignmentId: job._id,
      })));
    }
  }
  console.log(`Seed Towers now has ${rows.length} requests in mixed statuses.`);
} catch (error) {
  console.error(error.message);
} finally {
  await mongoose.disconnect();
}
