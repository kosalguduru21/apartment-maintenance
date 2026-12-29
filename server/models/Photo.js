import mongoose from 'mongoose';

const id = mongoose.Schema.Types.ObjectId;
const photoSchema = new mongoose.Schema(
  {
    workOrderId: { type: id, ref: 'WorkOrder', required: true, index: true },
    assignmentId: { type: id, ref: 'Assignment', required: true },
    contentType: { type: String, enum: ['image/jpeg', 'image/png'], required: true },
    data: { type: Buffer, required: true, select: false },
  },
  { timestamps: true }
);

export default mongoose.model('Photo', photoSchema);
