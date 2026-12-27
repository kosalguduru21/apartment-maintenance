import 'dotenv/config';
import mongoose from 'mongoose';
import Chunk from '../models/Chunk.js';
import CaseVector from '../models/CaseVector.js';

const vector = { type: 'vector', path: 'embedding', numDimensions: 768, similarity: 'cosine' };
const filter = (path) => ({ type: 'filter', path });

try {
  await mongoose.connect(process.env.MONGODB_URI);
  for (const [model, name, filters] of [
    [Chunk, 'chunk_index', ['propertyId', 'audience']],
    [CaseVector, 'case_index', ['propertyId']],
  ]) {
    await model.createCollection();
    const existing = await model.collection.listSearchIndexes(name).toArray();
    if (existing.length) console.log(`${name} already exists`);
    else {
      await model.collection.createSearchIndex({ name, type: 'vectorSearch', definition: { fields: [vector, ...filters.map(filter)] } });
      console.log(`${name} created`);
    }
  }
} catch (error) {
  console.error(error.message);
} finally {
  await mongoose.disconnect();
}
