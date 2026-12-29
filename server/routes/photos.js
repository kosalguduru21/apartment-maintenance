import { Router } from 'express';
import multer from 'multer';
import Photo from '../models/Photo.js';
import WorkOrder from '../models/WorkOrder.js';
import Assignment from '../models/Assignment.js';
import { requireAuth, requireCsrf } from '../middleware/auth.js';
import { membershipsFor } from '../services/access.js';
import { HttpError } from '../services/errors.js';
import { objectId } from '../services/validation.js';

const router = Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 2 * 1024 * 1024, files: 1 } }).single('photo');
const readPhoto = (req, res, next) =>
  upload(req, res, (error) => next(error && new HttpError(400, 'Choose one photo up to 2 MB')));

// Who may see this job's photos, and which of them
async function access(user, orderId) {
  const order = await WorkOrder.findById(objectId.parse(orderId));
  if (!order) throw new HttpError(404, 'Not found');
  const mine = await membershipsFor(user._id, order.propertyId);
  const manager = mine.some((m) => m.role === 'manager');
  const resident = mine.some(
    (m) => m.role === 'resident' && (order.area === 'shared' || String(m.unitId) === String(order.unitId))
  );
  const job = mine.some((m) => m.role === 'vendor')
    ? await Assignment.findOne({
        workOrderId: order._id, vendorId: user._id,
        $or: [{ accessEndsAt: null }, { accessEndsAt: { $gt: new Date() } }],
      }).sort('-createdAt')
    : null;
  if (!manager && !resident && !job) throw new HttpError(404, 'Not found');
  const filter = { workOrderId: order._id, ...(!manager && !resident && { assignmentId: job._id }) };
  const canUpload = Boolean(job?.active) && ['scheduled', 'in_progress', 'completed'].includes(order.status);
  return { order, job, filter, canUpload };
}

router.get('/:id/photos', requireAuth, async (req, res) => {
  const { filter, canUpload } = await access(req.user, req.params.id);
  const photos = await Photo.find(filter).sort('createdAt');
  res.json({ photos: photos.map((p) => p._id), canUpload });
});

router.get('/:id/photos/:photoId', requireAuth, async (req, res) => {
  const { filter } = await access(req.user, req.params.id);
  const photo = await Photo.findOne({ ...filter, _id: objectId.parse(req.params.photoId) }).select('+data');
  if (!photo) throw new HttpError(404, 'Not found');
  res.set({ 'Content-Type': photo.contentType, 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'private, no-store' });
  res.send(photo.data);
});

router.post('/:id/photos', requireAuth, requireCsrf, readPhoto, async (req, res) => {
  const { order, job, canUpload } = await access(req.user, req.params.id);
  if (!canUpload) throw new HttpError(403, 'Only the assigned vendor can add photos now');
  // Check the file's first bytes, not just its name
  const start = req.file?.buffer.subarray(0, 4).toString('hex') ?? '';
  const contentType = start.startsWith('ffd8ff') ? 'image/jpeg' : start === '89504e47' ? 'image/png' : null;
  if (!contentType) throw new HttpError(400, 'Choose a JPG or PNG photo');
  if ((await Photo.countDocuments({ assignmentId: job._id })) >= 3) {
    throw new HttpError(409, 'Three photos is the limit');
  }
  await Photo.create({ workOrderId: order._id, assignmentId: job._id, contentType, data: req.file.buffer });
  res.status(201).json({ message: 'Photo added' });
});

export default router;
