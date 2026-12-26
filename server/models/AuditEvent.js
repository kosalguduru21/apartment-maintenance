import mongoose from 'mongoose';

const id = mongoose.Schema.Types.ObjectId;
const auditSchema = new mongoose.Schema(
  {
    actorId: { type: id, ref: 'User', default: null }, // null = setup script
    targetUserId: { type: id, ref: 'User' },
    propertyId: { type: id, ref: 'Property' },
    action: { type: String, required: true },
    role: String,
  },
  { timestamps: true }
);

export default mongoose.model('AuditEvent', auditSchema);
