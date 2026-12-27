import mongoose from 'mongoose';

const documentSchema = new mongoose.Schema(
  {
    propertyId: { type: mongoose.Schema.Types.ObjectId, ref: 'Property', required: true },
    title: { type: String, required: true },
    version: { type: Number, required: true },
    audience: { type: String, enum: ['residents', 'managers'], required: true },
    type: { type: String, enum: ['pdf', 'txt'], required: true },
    file: { type: Buffer, select: false },
    pages: { type: [String], select: false }, // extracted text
    status: { type: String, enum: ['extracting', 'embedding', 'ready', 'failed', 'replaced'], default: 'extracting' },
    error: String,
  },
  { timestamps: true }
);
documentSchema.index({ propertyId: 1, title: 1, version: 1 }, { unique: true });

export default mongoose.model('Document', documentSchema);
