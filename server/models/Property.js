import mongoose from 'mongoose';

const contact = { _id: false, label: String, value: String };

const propertySchema = new mongoose.Schema(
  {
    name: { type: String, required: true },
    address: { type: String, required: true },
    officeHours: { type: String, default: '' },
    contacts: [contact],
    emergencyContacts: [contact],
    published: { type: Boolean, default: false },
    // Largest estimate a manager may approve. Above this, the admin decides.
    approvalLimit: { type: Number, default: 5000 },
  },
  { timestamps: true }
);

export default mongoose.model('Property', propertySchema);
