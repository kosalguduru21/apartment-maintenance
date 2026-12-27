import { OllamaEmbeddings } from '@langchain/ollama';

export const MODEL = 'nomic-embed-text';
const ollama = new OllamaEmbeddings({ model: MODEL, baseUrl: 'http://127.0.0.1:11434' });

// nomic-embed-text expects these prefixes
export const embedDocuments = (texts) => ollama.embedDocuments(texts.map((t) => `search_document: ${t}`));
export const embedQuery = (text) => ollama.embedQuery(`search_query: ${text}`);
