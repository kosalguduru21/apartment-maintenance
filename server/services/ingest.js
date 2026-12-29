import { extractText, getDocumentProxy } from 'unpdf';
import Document from '../models/Document.js';
import Chunk from '../models/Chunk.js';
import { embedDocuments, modelVersion, MODEL } from './embeddings.js';

const split = (text, size = 800, overlap = 150) => {
  const clean = text.replace(/\s+/g, ' ').trim();
  const parts = [];
  for (let i = 0; i < clean.length; i += size - overlap) parts.push(clean.slice(i, i + size));
  return parts;
};

export async function processDocument(id) {
  const doc = await Document.findById(id).select('+file');
  if (!doc) return;
  try {
    let pages = [doc.file.toString('utf8')];
    if (doc.type === 'pdf') {
      const pdf = await getDocumentProxy(new Uint8Array(doc.file));
      ({ text: pages } = await extractText(pdf, { mergePages: false }));
    }
    const pieces = pages.flatMap((page, i) => split(page).map((text) => ({ page: i + 1, text })));
    if (!pieces.length) throw new Error('No readable text. Scanned PDFs are not supported.');
    if (pieces.length > 300) throw new Error('Document is too long');
    await Document.updateOne({ _id: id }, { pages, status: 'embedding' });

    const vectors = await embedDocuments(pieces.map((p) => p.text));
    if (!(await Document.exists({ _id: id }))) return; // deleted meanwhile
    const installed = await modelVersion();
    await Chunk.deleteMany({ documentId: id }); // a retry never makes duplicates
    const { propertyId, audience, version, title } = doc;
    await Chunk.insertMany(
      pieces.map((p, i) => ({ ...p, documentId: id, propertyId, audience, version, embedding: vectors[i], model: MODEL, modelVersion: installed }))
    );
    await Document.updateOne({ _id: id }, { status: 'ready', error: '' });

    // Older versions stop being searchable
    const older = await Document.find({ propertyId, title, version: { $lt: version } });
    await Chunk.deleteMany({ documentId: { $in: older.map((d) => d._id) } });
    await Document.updateMany({ _id: { $in: older.map((d) => d._id) } }, { status: 'replaced' });
  } catch (error) {
    console.error('Document failed:', error.message);
    await Document.updateOne({ _id: id }, { status: 'failed', error: error.message.slice(0, 200) });
  }
}
