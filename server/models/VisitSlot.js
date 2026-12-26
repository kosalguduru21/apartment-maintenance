import mongoose from 'mongoose';

// One document per vendor per half hour. The unique index makes double booking impossible.
const visitSlotSchema = new mongoose.Schema({
  vendorId: { type: mongoose.Schema.Types.ObjectId, required: true },
  slot: { type: Date, required: true },
  assignmentId: { type: mongoose.Schema.Types.ObjectId, required: true, index: true },
});
visitSlotSchema.index({ vendorId: 1, slot: 1 }, { unique: true });

export default mongoose.model('VisitSlot', visitSlotSchema);
