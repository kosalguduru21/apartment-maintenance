import mongoose from 'mongoose';

const id = mongoose.Schema.Types.ObjectId;
const assignmentSchema = new mongoose.Schema(
  {
    workOrderId: { type: id, ref: 'WorkOrder', required: true },
    propertyId: { type: id, ref: 'Property', required: true },
    vendorId: { type: id, ref: 'User', required: true, index: true },
    active: { type: Boolean, default: true },
    estimateRequired: { type: Boolean, default: false },
    estimate: {
      amount: Number,
      notes: String,
      status: { type: String, enum: ['none', 'pending', 'approved', 'rejected'], default: 'none' },
    },
    visit: { start: Date, end: Date },
    completionNotes: String,
    // Vendor can no longer see the job after this time
    accessEndsAt: { type: Date, default: null },
  },
  { timestamps: true }
);
// Only one active assignment for each work order
assignmentSchema.index({ workOrderId: 1 }, { unique: true, partialFilterExpression: { active: true } });

export default mongoose.model('Assignment', assignmentSchema);
