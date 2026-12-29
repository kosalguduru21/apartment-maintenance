import { tool } from '@langchain/core/tools';
import { z } from 'zod';
import ToolLog from '../models/ToolLog.js';
import { openOrders, skilledVendors, planVisits } from './scheduling.js';

// propertyId comes from the permission check, never from the model
export function buildTools(propertyId, onPlan) {
  return [
    tool(async (input) => {
      if (input.propertyId !== propertyId) throw new Error('That property is not allowed');
      const { eligible, blocked } = await openOrders(propertyId);
      return JSON.stringify({ orders: eligible.map(({ order }) => ({ orderId: order._id, jobType: order.category })), blocked });
    }, { name: 'readOpenOrders', description: 'List open non-emergency jobs', schema: z.object({ propertyId: z.string() }) }),
    tool(async ({ jobTypes }) => JSON.stringify(await skilledVendors(propertyId, jobTypes)),
      { name: 'checkVendorSkills', description: 'Find approved vendors for job types', schema: z.object({ jobTypes: z.array(z.string()).max(10) }) }),
    tool(async ({ orderIds, vendorIds }) => {
      const plan = await planVisits(propertyId, orderIds, vendorIds);
      onPlan(plan);
      return JSON.stringify(plan);
    }, { name: 'intersectAccessWindows', description: 'Find feasible visit times next week', schema: z.object({ orderIds: z.array(z.string()).max(20), vendorIds: z.array(z.string()).max(20) }) }),
  ];
}

// Runs one tool call and logs it. A failure is reported as a failure.
export async function runTool(tools, call, { userId, propertyId }) {
  const started = Date.now();
  const log = { userId, propertyId, tool: call.name, status: 'ok' };
  let output;
  try {
    const chosen = tools.find((t) => t.name === call.name);
    if (!chosen) throw new Error('Unknown tool');
    log.input = chosen.schema.parse(call.args); // only validated input is recorded
    output = await chosen.invoke(log.input);
  } catch (error) {
    log.status = 'error';
    log.error = error.message.slice(0, 200);
    output = `Tool failed: ${log.error}`;
  }
  log.durationMs = Date.now() - started;
  await ToolLog.create(log);
  return { output, step: { tool: log.tool, status: log.status, durationMs: log.durationMs } };
}
