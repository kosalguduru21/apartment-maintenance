import mongoose from 'mongoose';

const sessionSchema = new mongoose.Schema({
  idHash: { type: String, required: true, unique: true },
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  csrfToken: { type: String, required: true },
  // MongoDB deletes the session automatically after this time
  expiresAt: { type: Date, required: true, expires: 0 },
});

export default mongoose.model('Session', sessionSchema);
