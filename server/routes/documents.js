import { Router } from 'express';
import multer from 'multer';
import { z } from 'zod';
import Document from '../models/Document.js';
import Chunk from '../models/Chunk.js';
import { requireAuth, requireCsrf } from '../middleware/auth.js';
import { requireManager } from '../middleware/access.js';
import { membershipsFor } from '../services/access.js';
import { processDocument } from '../services/ingest.js';
import { HttpError } from '../services/errors.js';
import { objectId } from '../services/validation.js';

const router = Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024, files: 1 } }).single('file');
const readFile = (req, res, next) =>
  upload(req, res, (error) => next(error && new HttpError(400, `Upload failed: ${error.message}`)));

router.post('/:propertyId/documents', requireAuth, requireCsrf, requireManager, readFile, async (req, res) => {
  const data = z
    .strictObject({ title: z.string().trim().min(3).max(100), audience: z.enum(['residents', 'managers']) })
    .parse({ ...req.body });
  const { file } = req;
  const name = file?.originalname.toLowerCase() ?? '';
  const type = name.endsWith('.pdf') ? 'pdf' : name.endsWith('.txt') ? 'txt' : null;
  const valid = type === 'pdf' ? file.buffer.subarray(0, 5).toString() === '%PDF-' : type === 'txt' && !file.buffer.includes(0);
  if (!valid) throw new HttpError(400, 'Upload a PDF or TXT file up to 5 MB');

  const { propertyId } = req.params;
  const last = await Document.findOne({ propertyId, title: data.title }).sort('-version');
  const doc = await Document.create({ ...data, propertyId, type, file: file.buffer, version: (last?.version ?? 0) + 1 });
  processDocument(doc._id).catch((e) => console.error(e.message)); // runs in the background
  res.status(202).json({ message: 'Upload received', documentId: doc._id });
});

router.get('/:propertyId/documents', requireAuth, async (req, res) => {
  const propertyId = objectId.parse(req.params.propertyId);
  const roles = (await membershipsFor(req.user._id, propertyId)).map((m) => m.role);
  const filter = { propertyId };
  if (!roles.includes('manager')) {
    if (!roles.includes('resident')) throw new HttpError(403, 'Not allowed');
    filter.audience = 'residents';
  }
  res.json({ documents: await Document.find(filter).sort('title -version') });
});

router.post('/:propertyId/documents/:id/retry', requireAuth, requireCsrf, requireManager, async (req, res) => {
  const stuck = new Date(Date.now() - 5 * 60_000);
  const doc = await Document.findOneAndUpdate(
    {
      _id: objectId.parse(req.params.id),
      propertyId: req.params.propertyId,
      $or: [{ status: 'failed' }, { status: { $in: ['extracting', 'embedding'] }, updatedAt: { $lt: stuck } }],
    },
    { status: 'extracting', error: '' }
  );
  if (!doc) throw new HttpError(409, 'This document cannot be retried');
  processDocument(doc._id).catch((e) => console.error(e.message));
  res.status(202).json({ message: 'Retry started' });
});

router.delete('/:propertyId/documents/:id', requireAuth, requireCsrf, requireManager, async (req, res) => {
  const doc = await Document.findOneAndDelete({ _id: objectId.parse(req.params.id), propertyId: req.params.propertyId });
  if (!doc) throw new HttpError(404, 'Document not found');
  await Chunk.deleteMany({ documentId: doc._id });
  res.json({ message: 'Document deleted' });
});

export default router;
