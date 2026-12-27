import mongoose from 'mongoose';

const id = mongoose.Schema.Types.ObjectId;
const proposalSchema = new mongoose.Schema(
  {
    propertyId: { type: id, required: true },
    managerId: { type: id, required: true },
    items: [{ _id: false, orderId: id, title: String, vendorId: id, vendorName: String, start: Date, end: Date }],
    conflicts: [String],
    status: { type: String, enum: ['proposed', 'applied'], default: 'proposed' },
  },
  { timestamps: true }
);

export default mongoose.model('Proposal', proposalSchema);
