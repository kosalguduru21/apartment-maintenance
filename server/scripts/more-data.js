import 'dotenv/config';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import User from '../models/User.js';
import Property from '../models/Property.js';
import Unit from '../models/Unit.js';
import Membership from '../models/Membership.js';
import WorkOrder from '../models/WorkOrder.js';
import Notice from '../models/Notice.js';
import { nextWeek } from '../services/scheduling.js';

// [unit, resident, category, title, description]
const homes = [
  ['103', 'Meera', 'electrical', 'Kitchen socket not working', 'The socket near the kitchen counter has no power.'],
  ['104', 'Arjun', 'carpentry', 'Wardrobe door is loose', 'The wardrobe door hinge has come loose.'],
  ['201', 'Priya', 'appliance', 'Water heater not heating', 'The water heater stays cold even after thirty minutes.'],
  ['202', 'Kiran', 'plumbing', 'Bathroom drain blocked', 'Water drains very slowly from the bathroom floor.'],
  ['203', 'Divya', 'other', 'Window latch broken', 'The bedroom window latch does not close properly.'],
  ['204', 'Rahul', 'plumbing', 'Ceiling damp patch', 'A damp patch is spreading on the bathroom ceiling.'],
];

const time = (hour) => { const d = nextWeek().from; d.setDate(d.getDate() + 3); d.setHours(hour); return d; };
const account = async (name, key, passwordHash) =>
  (await User.findOne({ email: `seed.${key}@example.com` }))
  ?? User.create({ name, email: `seed.${key}@example.com`, passwordHash, emailVerified: true });

try {
  await mongoose.connect(process.env.MONGODB_URI);
  const property = await Property.findOne({ name: 'Seed Towers' });
  if (!property) throw new Error('Run "node scripts/seed.js" first.');
  const propertyId = property._id;
  const passwordHash = await bcrypt.hash('DemoPass123', 12);
  let added = 0;

  for (const [number, name, category, title, description] of homes) {
    if (await Unit.exists({ propertyId, number })) continue;
    const unit = await Unit.create({ propertyId, number });
    const user = await account(name, `unit${number}`, passwordHash);
    await Membership.create({ userId: user._id, propertyId, unitId: unit._id, role: 'resident' });
    await WorkOrder.create({
      propertyId, unitId: unit._id, reportedBy: user._id, area: 'unit', category, title, description,
      accessWindows: [{ start: time(10), end: time(16) }], timeline: [{ by: 'resident', text: 'Request submitted' }],
    });
    added += 1;
  }

  const electrician = await account('Seed Electrician', 'electrician', passwordHash);
  await Membership.updateOne(
    { userId: electrician._id, propertyId, unitId: null, role: 'vendor' },
    { active: true, skills: ['electrical', 'appliance'] },
    { upsert: true }
  );
  for (const [title, body] of [
    ['Lift maintenance', 'The lift will be serviced on Saturday from 10 AM to noon.'],
    ['Pest control visit', 'Pest control for common areas is planned for next Friday.'],
  ]) {
    await Notice.updateOne({ propertyId, title }, { body, public: true }, { upsert: true });
  }
  console.log(`Added ${added} units with residents and reports, one electrician and two notices.`);
} catch (error) {
  console.error(error.message);
} finally {
  await mongoose.disconnect();
}
