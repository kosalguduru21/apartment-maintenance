import { Router } from 'express';
import WorkOrder from '../models/WorkOrder.js';
import CaseVector from '../models/CaseVector.js';
import { requireAuth } from '../middleware/auth.js';
import { isManager } from '../services/access.js';
import { embedDocuments, embedQuery, modelVersion, MODEL } from '../services/embeddings.js';
import { HttpError } from '../services/errors.js';
import { objectId } from '../services/validation.js';

const router = Router();
const textOf = (o) => `${o.title}. ${o.description}`;

router.get('/:id/related', requireAuth, async (req, res) => {
  const order = await WorkOrder.findById(objectId.parse(req.params.id));
  if (!order || !(await isManager(req.user._id, order.propertyId))) throw new HttpError(403, 'Not allowed');
  const { propertyId } = order;
  let hits;
  try {
    // Index any reports in this property that are not indexed yet
    const installed = await modelVersion();
    const done = await CaseVector.find({ propertyId, model: MODEL, modelVersion: installed }).distinct('workOrderId');
    const missing = await WorkOrder.find({ propertyId, _id: { $nin: done } }).limit(100);
    if (missing.length) {
      const vectors = await embedDocuments(missing.map(textOf));
      await CaseVector.bulkWrite(
        missing.map((o, i) => ({
          updateOne: { filter: { workOrderId: o._id }, update: { propertyId, embedding: vectors[i], model: MODEL, modelVersion: installed }, upsert: true },
        }))
      );
    }
    hits = await CaseVector.aggregate([
      {
        $vectorSearch: {
          index: 'case_index', path: 'embedding', queryVector: await embedQuery(textOf(order)),
          filter: { propertyId }, numCandidates: 50, limit: 6,
        },
      },
      { $project: { workOrderId: 1, score: { $meta: 'vectorSearchScore' } } },
    ]);
  } catch (error) {
    console.error('Related search failed:', error.message);
    throw new HttpError(503, 'Related search is unavailable. Check that Ollama is running.');
  }
  const close = hits.filter((h) => String(h.workOrderId) !== String(order._id) && h.score >= 0.8).slice(0, 5);
  const orders = await WorkOrder.find({ _id: { $in: close.map((h) => h.workOrderId) }, propertyId })
    .select('title status area createdAt');
  const related = close.flatMap((h) => {
    const found = orders.find((o) => String(o._id) === String(h.workOrderId));
    return found ? [{ ...found.toObject(), score: Number(h.score.toFixed(3)) }] : [];
  });
  res.json({ related, note: 'Possible links only. They may not share a cause.' });
});

export default router;
