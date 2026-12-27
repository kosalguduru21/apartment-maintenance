import 'dotenv/config';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import Membership from '../models/Membership.js';
import WorkOrder from '../models/WorkOrder.js';
import { login, BASE } from './client.js';

let manager, ravi, vendor, home;
const made = [];

before(async () => {
  await mongoose.connect(process.env.MONGODB_URI);
  [manager, ravi, vendor] = await Promise.all(['manager', 'resident2', 'vendor'].map(login));
  home = (await ravi('/memberships/mine')).data.memberships[0];
});
after(async () => {
  await Membership.updateOne({ _id: home._id }, { active: true });
  await WorkOrder.deleteMany({ _id: { $in: made } });
  await mongoose.disconnect();
});

test('public notices and community details need no login', async () => {
  const notices = await (await fetch(`${BASE}/notices`)).json();
  const info = await (await fetch(`${BASE}/community-info`)).json();
  assert.ok(notices.notices.length > 0);
  assert.ok(info.communities.some((c) => c.name === 'Seed Towers'));
});

test('an emergency request returns contacts, and an unassigned vendor cannot open it', async () => {
  const res = await ravi('/work-orders', 'POST', {
    propertyId: home.propertyId._id, area: 'shared', category: 'electrical', urgency: 'emergency',
    title: 'Sparking panel test', description: 'Automated emergency test report.',
  });
  assert.equal(res.status, 201);
  made.push(res.data.workOrder._id);
  assert.ok(res.data.emergency.contacts.length > 0);
  assert.equal((await vendor(`/work-orders/${made[0]}`)).status, 404);
});

// A tiny one-page PDF built in code
function pdf(text) {
  const stream = `BT /F1 12 Tf 20 100 Td (${text}) Tj ET`;
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 600 200] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
  ];
  let out = '%PDF-1.4\n';
  const offsets = objects.map((body, i) => {
    const at = out.length;
    out += `${i + 1} 0 obj\n${body}\nendobj\n`;
    return String(at).padStart(10, '0') + ' 00000 n \n';
  });
  const xref = out.length;
  out += `xref\n0 6\n0000000000 65535 f \n${offsets.join('')}trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return out;
}

async function upload(name, content) {
  const body = new FormData();
  body.append('title', `Test ${name}`);
  body.append('audience', 'managers');
  body.append('file', new Blob([content]), name);
  const path = `/properties/${home.propertyId._id}/documents`;
  const { data } = await manager(path, 'POST', body);
  for (let i = 0; i < 30; i++) {
    await new Promise((r) => setTimeout(r, 2000));
    const doc = (await manager(path)).data.documents.find((d) => d._id === data.documentId);
    if (['ready', 'failed'].includes(doc.status)) return { doc, path: `${path}/${doc._id}` };
  }
  throw new Error('Document never finished');
}

test('a PDF is processed, and only a failed document can be retried', async () => {
  const good = await upload('sample.pdf', pdf('Lift maintenance happens every month.'));
  assert.equal(good.doc.status, 'ready');
  assert.equal((await manager(`${good.path}/retry`, 'POST')).status, 409);
  const bad = await upload('blank.txt', '    ');
  assert.equal((await manager(`${bad.path}/retry`, 'POST')).status, 202);
  await new Promise((r) => setTimeout(r, 3000));
  await manager(good.path, 'DELETE');
  await manager(bad.path, 'DELETE');
});

test('a removed member loses access at once', async () => {
  const units = `/properties/${home.propertyId._id}/units`;
  assert.equal((await ravi(units)).status, 200);
  assert.equal((await manager(`/memberships/${home._id}`, 'DELETE')).status, 200);
  assert.equal((await ravi(units)).status, 403);
});
