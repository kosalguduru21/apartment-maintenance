import mongoose from 'mongoose';

const id = mongoose.Schema.Types.ObjectId;
const membershipSchema = new mongoose.Schema(
  {
    userId: { type: id, ref: 'User', required: true },
    propertyId: { type: id, ref: 'Property', required: true },
    unitId: { type: id, ref: 'Unit', default: null },
    role: { type: String, enum: ['resident', 'manager', 'vendor'], required: true },
    skills: [String], // vendors only
    active: { type: Boolean, default: true },
  },
  { timestamps: true }
);
membershipSchema.index({ userId: 1, propertyId: 1, unitId: 1, role: 1 }, { unique: true });

export default mongoose.model('Membership', membershipSchema);
