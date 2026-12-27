import 'dotenv/config';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import User from '../models/User.js';
import Property from '../models/Property.js';
import Unit from '../models/Unit.js';
import Membership from '../models/Membership.js';
import WorkOrder from '../models/WorkOrder.js';
import Notice from '../models/Notice.js';
import Document from '../models/Document.js';
import { processDocument } from '../services/ingest.js';
import { nextWeek } from '../services/scheduling.js';

const POLICY = 'Maintenance policy. Leaks in shared pipes are repaired by the property. Residents are responsible for damage caused by misuse. Report water leaks immediately. Office hours are Monday to Friday, 9 AM to 5 PM. Electrical faults in common corridors are repaired by the property. Residents replace their own light bulbs. Contractors need an access window chosen by the resident. Emergency repairs are never delayed for estimate approval.';

try {
  await mongoose.connect(process.env.MONGODB_URI);
  if (await Property.exists({ name: 'Seed Towers' })) {
    console.log('Sample data already exists.');
  } else {
    const passwordHash = await bcrypt.hash('DemoPass123', 12);
    const user = (name, key) => User.create({ name, email: `seed.${key}@example.com`, passwordHash, emailVerified: true });
    const [manager, asha, ravi, vendor] = await Promise.all([
      user('Seed Manager', 'manager'), user('Asha', 'resident1'), user('Ravi', 'resident2'), user('Seed Plumber', 'vendor'),
    ]);
    const property = await Property.create({
      name: 'Seed Towers', address: '5 Sample Street', published: true, officeHours: 'Mon-Fri 9-5',
      contacts: [{ label: 'Office', value: '000-000-0000' }],
      emergencyContacts: [{ label: 'Security desk (sample)', value: '000-000-0001' }],
    });
    await Property.create({ name: 'Seed Annex', address: '6 Sample Street' });
    const propertyId = property._id;
    const [u1, u2] = await Unit.create([{ propertyId, number: '101' }, { propertyId, number: '102' }]);
    await Membership.create([
      { userId: manager._id, propertyId, role: 'manager' },
      { userId: asha._id, propertyId, unitId: u1._id, role: 'resident' },
      { userId: ravi._id, propertyId, unitId: u2._id, role: 'resident' },
      { userId: vendor._id, propertyId, role: 'vendor', skills: ['plumbing'] },
    ]);
    // Wednesday of next week, so the scheduling agent can plan these
    const day = (h) => { const d = nextWeek().from; d.setDate(d.getDate() + 2); d.setHours(h, 0, 0, 0); return d; };
    const report = (who, unit, title, description) => ({
      propertyId, unitId: unit._id, reportedBy: who._id, area: 'unit', category: 'plumbing', title, description,
      accessWindows: [{ start: day(10), end: day(15) }], timeline: [{ by: 'resident', text: 'Request submitted' }],
    });
    await WorkOrder.create([
      report(asha, u1, 'Low water pressure', 'The shared pipe is giving very low water pressure.'),
      report(ravi, u2, 'Weak flow from shared pipe', 'Water flow from the shared pipe has become very weak.'),
    ]);
    await Notice.create({ propertyId, title: 'Water tank cleaning', body: 'Water will be off on Sunday morning.', public: true });
    const doc = await Document.create({
      propertyId, title: 'Seed maintenance policy', version: 1, audience: 'residents', type: 'txt', file: Buffer.from(POLICY),
    });
    await processDocument(doc._id);
    console.log('Sample data created. Password for every seed account: DemoPass123');
  }
} catch (error) {
  console.error(error.message);
} finally {
  await mongoose.disconnect();
}
