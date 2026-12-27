import 'dotenv/config';
import { test, before, after } from 'node:test';
import mongoose from 'mongoose';
import WorkOrder from '../models/WorkOrder.js';
import Assignment from '../models/Assignment.js';
import VisitSlot from '../models/VisitSlot.js';
import assert from 'node:assert/strict';
import { login } from './client.js';

let manager, asha, ravi, vendor, property, unit, vendorId;
// A random future day, so repeated runs do not clash
const offset = 30 + Math.floor(Math.random() * 300);
const at = (hour) => { const d = new Date(); d.setDate(d.getDate() + offset); d.setHours(hour, 0, 0, 0); return d.toISOString(); };

before(async () => {
  [manager, asha, ravi, vendor] = await Promise.all(['manager', 'resident1', 'resident2', 'vendor'].map(login));
  const mine = await asha('/memberships/mine');
  const home = mine.data.memberships.find((m) => m.propertyId.name === 'Seed Towers');
  [property, unit] = [home.propertyId._id, home.unitId._id];
  vendorId = (await vendor('/auth/me')).data.user.id;
});

// Remove the test jobs so they do not clutter the demo
after(async () => {
  await mongoose.connect(process.env.MONGODB_URI);
  const ids = await WorkOrder.find({ propertyId: property, title: 'Test leak' }).distinct('_id');
  const jobs = await Assignment.find({ workOrderId: { $in: ids } }).distinct('_id');
  await VisitSlot.deleteMany({ assignmentId: { $in: jobs } });
  await Assignment.deleteMany({ _id: { $in: jobs } });
  await WorkOrder.deleteMany({ _id: { $in: ids } });
  await mongoose.disconnect();
});

async function newJob(estimateRequired) {
  const order = await asha('/work-orders', 'POST', {
    propertyId: property, unitId: unit, area: 'unit', category: 'plumbing', title: 'Test leak',
    description: 'Automated test of a leaking pipe.', accessWindows: [{ start: at(9), end: at(17) }],
  });
  assert.equal(order.status, 201);
  const id = order.data.workOrder._id;
  const job = await manager(`/work-orders/${id}/assignment`, 'POST', { vendorUserId: vendorId, estimateRequired });
  assert.equal(job.status, 201);
  return { id, progress: (body) => vendor(`/assignments/${job.data.assignment._id}/progress`, 'PATCH', body) };
}
const visit = (hour) => ({ action: 'propose_visit', start: at(hour), end: at(hour + 1) });
const finish = async (job) => {
  assert.equal((await job.progress({ action: 'start' })).status, 200);
  assert.equal((await job.progress({ action: 'complete', notes: 'Fixed during the automated test.' })).status, 200);
};

test('main workflow, including a reopened case', async () => {
  const job = await newJob(true);
  assert.equal((await job.progress(visit(9))).status, 409); // estimate not approved
  assert.equal((await job.progress({ action: 'estimate', amount: 500, notes: 'Test estimate' })).status, 200);
  assert.equal((await manager(`/work-orders/${job.id}/estimate-decision`, 'POST', { decision: 'approve' })).status, 200);
  assert.equal((await job.progress(visit(9))).status, 200);
  await finish(job);
  assert.equal((await asha(`/work-orders/${job.id}/completion-review`, 'POST', { resolved: false })).status, 200);
  assert.equal((await asha(`/work-orders/${job.id}`)).data.workOrder.status, 'reopened');
});

test('forbidden access is refused', async () => {
  const job = await newJob(false);
  assert.equal((await ravi(`/work-orders/${job.id}`)).status, 404);
  assert.equal((await asha(`/work-orders/${job.id}/assignment`, 'POST', { vendorUserId: vendorId, estimateRequired: false })).status, 403);
  assert.equal((await asha(`/properties/${property}/members`)).status, 403);
  assert.equal((await manager('/auth/logout', 'POST', undefined, false)).status, 403); // no CSRF token
});

test('two visits at the same time cannot both be booked', async () => {
  const jobs = [await newJob(false), await newJob(false)];
  const results = await Promise.all(jobs.map((j) => j.progress(visit(12))));
  assert.deepEqual(results.map((r) => r.status).sort(), [200, 409]);
  await finish(jobs[results[0].status === 200 ? 0 : 1]);
});

test('a document with no text is marked failed', async () => {
  const body = new FormData();
  body.append('title', 'Empty test file');
  body.append('audience', 'managers');
  body.append('file', new Blob(['     ']), 'empty.txt');
  const path = `/properties/${property}/documents`;
  const upload = await manager(path, 'POST', body);
  assert.equal(upload.status, 202);
  await new Promise((r) => setTimeout(r, 3000));
  const doc = (await manager(path)).data.documents.find((d) => d._id === upload.data.documentId);
  assert.equal(doc.status, 'failed');
  await manager(`${path}/${doc._id}`, 'DELETE');
});
