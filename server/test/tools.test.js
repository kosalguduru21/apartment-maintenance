import 'dotenv/config';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { buildTools, runTool } from '../services/agentTools.js';

before(() => mongoose.connect(process.env.MONGODB_URI));
after(() => mongoose.disconnect());

test('a tool error is reported and never turned into a plan', async () => {
  const propertyId = String(new mongoose.Types.ObjectId());
  let plan = null;
  const tools = buildTools(propertyId, (p) => { plan = p; });
  const context = { userId: new mongoose.Types.ObjectId(), propertyId };
  for (const call of [
    { name: 'readOpenOrders', args: { propertyId: String(new mongoose.Types.ObjectId()) } }, // another property
    { name: 'intersectAccessWindows', args: { orderIds: 'wrong' } }, // invalid input
    { name: 'deleteEverything', args: {} }, // unknown tool
  ]) {
    const { output, step } = await runTool(tools, call, context);
    assert.equal(step.status, 'error');
    assert.match(String(output), /^Tool failed/);
  }
  assert.equal(plan, null);
});
