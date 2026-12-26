import { isManager } from '../services/access.js';
import { objectId } from '../services/validation.js';

export function requireAdmin(req, res, next) {
  if (!req.user.isAdmin) return res.status(403).json({ message: 'Not allowed' });
  next();
}

export async function requireManager(req, res, next) {
  const propertyId = objectId.parse(req.params.propertyId);
  if (!(await isManager(req.user._id, propertyId))) {
    return res.status(403).json({ message: 'Not allowed' });
  }
  next();
}
