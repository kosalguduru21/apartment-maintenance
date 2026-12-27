import mongoose from 'mongoose';

const id = mongoose.Schema.Types.ObjectId;
const toolLogSchema = new mongoose.Schema(
  { userId: id, propertyId: id, tool: String, input: Object, status: String, durationMs: Number, error: String },
  { timestamps: true }
);

export default mongoose.model('ToolLog', toolLogSchema);
