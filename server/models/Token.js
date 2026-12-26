import mongoose from 'mongoose';

const tokenSchema = new mongoose.Schema({
  tokenHash: { type: String, required: true, unique: true },
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  type: { type: String, enum: ['verify', 'reset'], required: true },
  expiresAt: { type: Date, required: true, expires: 0 },
});

export default mongoose.model('Token', tokenSchema);
