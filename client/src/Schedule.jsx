import { useState } from 'react';
import { api } from './api';
import { Field, Form, Status, useLoad, time } from './ui';

export default function Schedule({ propertyId }) {
  const vendors = useLoad(`/scheduling-agent/vendors/${propertyId}`);
  const [plan, setPlan] = useState(null);
  const [results, setResults] = useState([]);

  async function ask({ request }) {
    setPlan(null);
    setResults([]);
    const data = await api('/scheduling-agent', 'POST', { propertyId, request });
    setPlan(data);
    return data.message;
  }
  async function approve() {
    const data = await api(`/scheduling-agent/${plan.proposal._id}/confirm`, 'POST', {});
    setPlan(null);
    setResults(data.results);
    return 'Done';
  }

  return (
    <details>
      <summary>Schedule visits</summary>
      <Status {...vendors} />
      {vendors.data?.vendors.map((v) => (
        <Form key={v._id} button={`Save skills for ${v.userId.name}`} onSend={async ({ skills }) => {
          const list = skills.toLowerCase().split(',').map((s) => s.trim()).filter(Boolean);
          await api(`/scheduling-agent/vendors/${v._id}/skills`, 'PUT', { skills: list });
          vendors.reload();
          return 'Skills saved';
        }}>
          <Field label={`Skills (now: ${v.skills?.join(', ') || 'none'})`} name="skills" placeholder="plumbing, electrical" />
        </Form>
      ))}
      <Form button="Propose a schedule" onSend={ask}>
        <Field label="Request" name="request" defaultValue="Arrange next week's non-emergency visits" />
      </Form>
      {plan?.steps.map((s, i) => <p key={i}><small>Tool {s.tool}: {s.status} ({s.durationMs} ms)</small></p>)}
      {plan?.proposal && (
        <>
          <ul>
            {plan.proposal.items.map((i) => <li key={i.orderId}>{i.title}: {i.vendorName}, {time(i.start)}</li>)}
          </ul>
          {plan.proposal.items.length === 0 && <p>No visits could be proposed.</p>}
          {plan.proposal.conflicts.map((c) => <p key={c} className="error">Unresolved: {c}</p>)}
          {plan.proposal.items.length > 0 && <Form button="Approve and book" onSend={approve} />}
        </>
      )}
      {results.map((r) => <p key={r}>{r}</p>)}
    </details>
  );
}
