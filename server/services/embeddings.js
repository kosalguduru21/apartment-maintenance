import { OllamaEmbeddings } from '@langchain/ollama';

export const MODEL = 'nomic-embed-text';
const ollama = new OllamaEmbeddings({ model: MODEL, baseUrl: 'http://127.0.0.1:11434' });

// nomic-embed-text expects these prefixes
export const embedDocuments = (texts) => ollama.embedDocuments(texts.map((t) => `search_document: ${t}`));
export const embedQuery = (text) => ollama.embedQuery(`search_query: ${text}`);

// The installed model's digest, so a changed model can be detected
export async function modelVersion() {
  const { models } = await (await fetch('http://127.0.0.1:11434/api/tags')).json();
  const found = models.find((m) => m.name.startsWith(MODEL));
  if (!found) throw new Error(`${MODEL} is not installed`);
  return found.digest.slice(0, 12);
}
