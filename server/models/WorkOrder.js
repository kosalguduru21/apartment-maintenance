import mongoose from 'mongoose';

const id = mongoose.Schema.Types.ObjectId;
const workOrderSchema = new mongoose.Schema(
  {
    propertyId: { type: id, ref: 'Property', required: true, index: true },
    unitId: { type: id, ref: 'Unit', default: null },
    reportedBy: { type: id, ref: 'User', required: true },
    area: { type: String, enum: ['unit', 'shared'], required: true },
    title: { type: String, required: true },
    description: { type: String, required: true },
    category: { type: String, required: true },
    urgency: { type: String, enum: ['normal', 'emergency'], default: 'normal' },
    accessWindows: [{ _id: false, start: Date, end: Date }],
    status: {
      type: String,
      enum: ['submitted', 'assigned', 'awaiting_approval', 'scheduled', 'in_progress', 'completed', 'closed', 'reopened'],
      default: 'submitted',
    },
    timeline: [{ _id: false, at: { type: Date, default: Date.now }, by: String, text: String }],
  },
  { timestamps: true }
);

export default mongoose.model('WorkOrder', workOrderSchema);
