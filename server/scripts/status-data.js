import 'dotenv/config';
import mongoose from 'mongoose';
import User from '../models/User.js';
import Property from '../models/Property.js';
import Membership from '../models/Membership.js';
import WorkOrder from '../models/WorkOrder.js';
import Assignment from '../models/Assignment.js';
import VisitSlot from '../models/VisitSlot.js';
import { nextWeek } from '../services/scheduling.js';

// [status, category, title]
const jobs = [
  ['assigned', 'electrical', 'Corridor light flickering'],
  ['awaiting_approval', 'appliance', 'Exhaust fan making noise'],
  ['scheduled', 'electrical', 'Doorbell not ringing'],
  ['in_progress', 'appliance', 'Intercom handset dead'],
  ['completed', 'electrical', 'Balcony switch loose'],
  ['closed', 'appliance', 'Chimney filter fault'],
  ['reopened', 'electrical', 'Stairwell light off again'],
];
const steps = ['assigned', 'scheduled', 'in_progress', 'completed', 'closed'];
const friday = (hour) => { const d = nextWeek().from; d.setDate(d.getDate() + 4); d.setHours(hour); return d; };

try {
  await mongoose.connect(process.env.MONGODB_URI);
  const property = await Property.findOne({ name: 'Seed Towers' });
  const vendor = await User.findOne({ email: 'seed.electrician@example.com' });
  if (!property || !vendor) throw new Error('Run seed.js and more-data.js first.');
  const propertyId = property._id;
  const homes = await Membership.find({ propertyId, role: 'resident', active: true });
  let added = 0;

  for (const [i, [status, category, title]] of jobs.entries()) {
    if (await WorkOrder.exists({ propertyId, title })) continue;
    const home = homes[i % homes.length];
    const start = friday(9 + i);
    const end = new Date(start.getTime() + 60 * 60_000);
    const reached = status === 'awaiting_approval' ? 0 : status === 'reopened' ? 3 : steps.indexOf(status);
    const timeline = [
      ['resident', 'Request submitted'], ['manager', 'Vendor assigned'], ['vendor', 'Visit time confirmed'],
      ['vendor', 'Work started'], ['vendor', 'Work completed'], ['resident', 'Resident confirmed it is fixed'],
    ].slice(0, reached + 2).map(([by, text]) => ({ by, text }));
    if (status === 'awaiting_approval') timeline.push({ by: 'vendor', text: 'Estimate sent' });
    if (status === 'reopened') timeline.push({ by: 'resident', text: 'Resident says it is not fixed' });

    const order = await WorkOrder.create({
      propertyId, unitId: home.unitId, reportedBy: home.userId, area: 'unit', category, title, status, timeline,
      description: `Sample report: ${title.toLowerCase()}.`,
      accessWindows: [{ start: friday(9), end: friday(17) }],
    });
    const job = await Assignment.create({
      workOrderId: order._id, propertyId, vendorId: vendor._id,
      estimateRequired: status === 'awaiting_approval',
      estimate: status === 'awaiting_approval' ? { amount: 1200, notes: 'Replace the fan motor', status: 'pending' } : undefined,
      visit: reached >= 1 ? { start, end } : undefined,
      completionNotes: reached >= 3 ? 'Repaired and tested on site.' : undefined,
      accessEndsAt: status === 'closed' ? new Date(Date.now() + 30 * 86_400_000) : null,
    });
    if (status === 'scheduled' || status === 'in_progress') {
      await VisitSlot.insertMany([0, 30].map((m) => ({
        vendorId: vendor._id, slot: new Date(start.getTime() + m * 60_000), assignmentId: job._id,
      })));
    }
    added += 1;
  }
  console.log(`Added ${added} requests in different statuses.`);
} catch (error) {
  console.error(error.message);
} finally {
  await mongoose.disconnect();
}
