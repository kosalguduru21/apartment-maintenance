import mongoose from 'mongoose';

const id = mongoose.Schema.Types.ObjectId;
const chunkSchema = new mongoose.Schema({
  documentId: { type: id, ref: 'Document', required: true, index: true },
  propertyId: { type: id, required: true },
  audience: String,
  version: Number,
  page: Number,
  text: String,
  embedding: [Number],
  model: String,
  modelVersion: String,
});

export default mongoose.model('Chunk', chunkSchema);
