import { useState } from 'react';
import { api } from './api';
import { Field, Form, Status, useLoad, words, time } from './ui';

function Row({ order, open }) {
  return (
    <li className={order.urgency === 'emergency' ? 'urgent' : ''}>
      <button className="row" onClick={() => open(order._id)}>
        <strong>{order.title}</strong>
        <span className="pill" data-status={order.status}>{words(order.status)}</span>
      </button>
    </li>
  );
}

export function OrderList({ open }) {
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const list = useLoad(`/work-orders?${new URLSearchParams({ ...(q && { q }), ...(status && { status }) })}`);
  const stages = ['submitted', 'assigned', 'awaiting_approval', 'scheduled', 'in_progress', 'completed', 'closed', 'reopened'];
  return (
    <section>
      <h2>Requests</h2>
      <div className="filters">
        <input placeholder="Search by title" value={q} onChange={(e) => setQ(e.target.value)} />
        <select value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">All statuses</option>
          {stages.map((s) => <option key={s} value={s}>{words(s)}</option>)}
        </select>
        <button onClick={list.reload}>Refresh</button>
      </div>
      <Status {...list} />
      {list.data?.workOrders.length === 0 && <p>No requests match.</p>}
      <ul>{list.data?.workOrders.map((o) => <Row key={o._id} order={o} open={open} />)}</ul>
    </section>
  );
}

export function NewRequest({ home, open }) {
  const community = useLoad('/community-info');
  const info = community.data?.communities.find((c) => c.name === home.propertyId.name);
  async function send(v) {
    const { start, end, area, ...rest } = v;
    const data = await api('/work-orders', 'POST', {
      ...rest,
      area,
      propertyId: home.propertyId._id,
      ...(area === 'unit' && { unitId: home.unitId._id }),
      accessWindows: start && end ? [{ start: new Date(start).toISOString(), end: new Date(end).toISOString() }] : [],
    });
    if (data.emergency) {
      alert(`${data.emergency.message}\n${data.emergency.contacts.map((c) => `${c.label}: ${c.value}`).join('\n')}`);
    }
    open(data.workOrder._id);
  }
  return (
    <section>
      <h2>Report a problem in {home.propertyId.name}, unit {home.unitId?.number}</h2>
      {info?.emergencyContacts.length > 0 && (
        <p className="alert">Emergency? Call now: {info.emergencyContacts.map((c) => `${c.label} ${c.value}`).join(', ')}</p>
      )}
      <Form button="Send request" onSend={send}>
        <Field label="Title" name="title" minLength={5} />
        <Field label="What is wrong?" name="description" as="textarea" minLength={10} />
        <Field label="Type" name="category" as="select">
          {['plumbing', 'electrical', 'carpentry', 'appliance', 'other'].map((c) => <option key={c}>{c}</option>)}
        </Field>
        <Field label="Where" name="area" as="select">
          <option value="unit">My unit</option>
          <option value="shared">Shared area</option>
        </Field>
        <Field label="Urgency" name="urgency" as="select">
          <option>normal</option>
          <option>emergency</option>
        </Field>
        <Field label="Access from" name="start" type="datetime-local" required={false} />
        <Field label="Access until" name="end" type="datetime-local" required={false} />
      </Form>
    </section>
  );
}

export function VendorJobs({ open }) {
  const jobs = useLoad('/assignments/mine');
  return (
    <section>
      <h2>Your schedule</h2>
      <Status {...jobs} />
      {jobs.data?.assignments.length === 0 && <p>No jobs assigned yet.</p>}
      <ul>
        {jobs.data?.assignments.filter((a) => a.active && a.workOrderId).map((a) => (
          <li key={a._id}>
            <button className="row" onClick={() => open(a.workOrderId._id)}>
              <strong>{a.workOrderId.title}</strong>
              <span>{a.visit?.start ? time(a.visit.start) : 'No visit yet'}</span>
              <span className="pill" data-status={a.workOrderId.status}>{words(a.workOrderId.status)}</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function Invite({ propertyId }) {
  const units = useLoad(`/properties/${propertyId}/units`);
  async function send({ email, role, unitId }) {
    const data = await api('/invitations', 'POST', { email, role, propertyId, ...(role === 'resident' && { unitId }) });
    return data.message;
  }
  return (
    <details>
      <summary>Invite a resident or vendor</summary>
      <Form button="Send invitation" onSend={send}>
        <Field label="Email" name="email" type="email" />
        <Field label="Role" name="role" as="select">
          <option>resident</option>
          <option>vendor</option>
        </Field>
        <Field label="Unit (residents only)" name="unitId" as="select" required={false}>
          {units.data?.units.map((u) => <option key={u._id} value={u._id}>{u.number}</option>)}
        </Field>
      </Form>
    </details>
  );
}
