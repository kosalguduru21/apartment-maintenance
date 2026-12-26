import mongoose from 'mongoose';

const noticeSchema = new mongoose.Schema(
  {
    propertyId: { type: mongoose.Schema.Types.ObjectId, ref: 'Property', required: true },
    title: { type: String, required: true },
    body: { type: String, required: true },
    public: { type: Boolean, default: false },
  },
  { timestamps: true }
);

export default mongoose.model('Notice', noticeSchema);
