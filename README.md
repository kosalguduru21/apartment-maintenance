# Apartment Maintenance Operations

Residents report problems, managers coordinate vendors, and AI helps find related reports, answer policy questions and propose schedules. A person approves every AI proposal.

**Stack:** React, Node.js, Express, Mongoose, MongoDB Atlas Vector Search, Ollama, LangChain JavaScript, Zod.

## Setup
1. Install Node.js and Ollama, then `ollama pull qwen3:8b` and `ollama pull nomic-embed-text`.
2. Copy `server/.env.example` to `server/.env` and fill it in. Allow your IP in Atlas.
3. In `server`: `npm install`, `node scripts/create-indexes.js`, `node scripts/seed.js`, `node index.js`.
4. In `client`: `npm install`, `npm run dev`, then open http://localhost:5173.
5. First administrator: register and verify an account, then `node scripts/make-admin.js EMAIL`.

## Sample accounts (password `DemoPass123`, local demo only)
`seed.manager@`, `seed.resident1@`, `seed.resident2@`, `seed.vendor@` (all `example.com`).

## Tests
With the server and Ollama running, in `server`: `node --test test/api.test.js` and `node test/evaluate.js`.

## Data model
```mermaid
erDiagram
  USER ||--o{ SESSION : has
  USER ||--o{ MEMBERSHIP : holds
  PROPERTY ||--o{ UNIT : contains
  PROPERTY ||--o{ MEMBERSHIP : scopes
  PROPERTY ||--o{ WORKORDER : receives
  WORKORDER ||--o{ ASSIGNMENT : has
  ASSIGNMENT ||--o{ VISITSLOT : reserves
  PROPERTY ||--o{ DOCUMENT : publishes
  DOCUMENT ||--o{ CHUNK : split_into
  WORKORDER ||--o| CASEVECTOR : indexed_as
  USER ||--o{ CONVERSATION : owns
```
Also: Token, Invitation, AuditEvent, Notice, Proposal, ToolLog. Estimates and visit times are stored on assignments.

## Access
```mermaid
flowchart LR
  Admin -->|creates properties, invites| Manager
  Manager -->|invites| Resident
  Manager -->|invites, assigns| Vendor
  Resident -->|own unit and shared reports| WorkOrder
  Manager -->|own properties| WorkOrder
  Vendor -->|assigned jobs, until access ends| WorkOrder
```

## Models and performance
- Chat and agent: `qwen3:8b`. Embeddings: `nomic-embed-text`, 768 dimensions.
- Hardware: AMD Ryzen 5 8640HS, AMD Radeon 760M integrated graphics, 16 GB RAM (15.3 GB usable), Windows
- Observed latency (qwen3:8b, 13 AI chat questions): median 7.7 s, range 7.0 to 26.6 s; the first question was slowest. Emergency replies (no AI): 0.3 to 0.5 s.
- Scheduling agent (4 cases): median 39.5 s, range 38.1 to 62.6 s; the first run was slowest.
## Known limitations
- Creating properties and setting approval limits are done through the API, with no screens.
- Completion evidence is written notes, with up to 3 optional photos per job. Scanned PDFs are not supported.
- Agent visits are one hour. Shared areas assume weekdays 10:00 to 17:00, in the server's time zone.
- Emergency detection in chat is a short keyword list and can miss wording.
- Rate limits are kept in memory. Built for local demonstration, not production.
- The chat can add conclusions the policy does not state (seen in evaluation question 2), so answers should be checked against the cited source.
- Creating properties and setting approval limits are done through the API, with no screens.