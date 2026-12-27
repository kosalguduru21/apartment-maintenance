import mongoose from 'mongoose';

const id = mongoose.Schema.Types.ObjectId;
const conversationSchema = new mongoose.Schema(
  {
    userId: { type: id, ref: 'User', required: true },
    propertyId: { type: id, ref: 'Property', required: true },
    messages: [
      {
        _id: false,
        role: { type: String, enum: ['user', 'assistant'] },
        text: String,
        sources: [{ _id: false, title: String, version: Number, page: Number }],
      },
    ],
  },
  { timestamps: true }
);
conversationSchema.index({ userId: 1, propertyId: 1 }, { unique: true });

export default mongoose.model('Conversation', conversationSchema);
