import mongoose from 'mongoose';

const unitSchema = new mongoose.Schema(
  {
    propertyId: { type: mongoose.Schema.Types.ObjectId, ref: 'Property', required: true },
    number: { type: String, required: true },
  },
  { timestamps: true }
);
unitSchema.index({ propertyId: 1, number: 1 }, { unique: true });

export default mongoose.model('Unit', unitSchema);
