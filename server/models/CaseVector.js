import mongoose from 'mongoose';

const id = mongoose.Schema.Types.ObjectId;
const caseVectorSchema = new mongoose.Schema({
  workOrderId: { type: id, ref: 'WorkOrder', required: true, unique: true },
  propertyId: { type: id, required: true },
  embedding: [Number],
  model: String,
  modelVersion: String,
});

export default mongoose.model('CaseVector', caseVectorSchema);
