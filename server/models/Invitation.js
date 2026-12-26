import mongoose from 'mongoose';

const id = mongoose.Schema.Types.ObjectId;
const invitationSchema = new mongoose.Schema(
  {
    tokenHash: { type: String, required: true, unique: true },
    email: { type: String, required: true, lowercase: true },
    role: { type: String, enum: ['resident', 'manager', 'vendor'], required: true },
    propertyId: { type: id, ref: 'Property', required: true },
    unitId: { type: id, ref: 'Unit', default: null },
    invitedBy: { type: id, ref: 'User', required: true },
    expiresAt: { type: Date, required: true },
    acceptedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

export default mongoose.model('Invitation', invitationSchema);
