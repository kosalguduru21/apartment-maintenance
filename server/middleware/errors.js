import { ZodError } from 'zod';
import { HttpError } from '../services/errors.js';

export function errorHandler(error, req, res, next) {
  if (error instanceof ZodError) {
    const errors = error.issues.map((i) => ({ field: i.path.join('.'), message: i.message }));
    return res.status(400).json({ message: 'Check your input', errors });
  }
  if (error instanceof HttpError) return res.status(error.status).json({ message: error.message });
  if (error.type === 'entity.parse.failed') return res.status(400).json({ message: 'Invalid JSON' });
  if (error.code === 11000) {
    return res.status(409).json({ message: 'Conflict: that time or record is already taken' });
  }
  console.error(error.message);
  res.status(500).json({ message: 'Something went wrong. Please try again.' });
}
