import 'dotenv/config';
import mongoose from 'mongoose';
import User from '../models/User.js';
import AuditEvent from '../models/AuditEvent.js';

const email = process.argv[2]?.toLowerCase();

try {
  await mongoose.connect(process.env.MONGODB_URI);
  if (await User.exists({ isAdmin: true })) {
    console.log('An administrator already exists. Nothing changed.');
  } else {
    const user = await User.findOneAndUpdate({ email, emailVerified: true }, { isAdmin: true });
    if (!user) {
      console.log('No verified user has that email.');
    } else {
      await AuditEvent.create({ targetUserId: user._id, role: 'admin', action: 'role_granted' });
      console.log('Administrator created.');
    }
  }
} catch (error) {
  console.error(error.message);
} finally {
  await mongoose.disconnect();
}
