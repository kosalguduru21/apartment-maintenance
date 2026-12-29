import 'dotenv/config';
import mongoose from 'mongoose';
import Document from '../models/Document.js';
import CaseVector from '../models/CaseVector.js';
import { processDocument } from '../services/ingest.js';

// Run after changing or updating the embedding model
try {
  await mongoose.connect(process.env.MONGODB_URI);
  const docs = await Document.find({ status: 'ready' });
  for (const doc of docs) await processDocument(doc._id);
  await CaseVector.deleteMany({}); // rebuilt at the next related-report search
  console.log(`Re-embedded ${docs.length} document(s).`);
} catch (error) {
  console.error(error.message);
} finally {
  await mongoose.disconnect();
}
