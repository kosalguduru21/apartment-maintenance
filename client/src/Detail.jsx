import { api } from './api';
import { Field, Form, Status, useLoad, words, time } from './ui';

export default function Detail({ id, user, roles, back }) {
  const detail = useLoad(`/work-orders/${id}`);
  if (!detail.data) return <><button onClick={back}>Back</button><Status {...detail} /></>;
  const { workOrder: order, assignment: job, nextStep } = detail.data;
  const at = order.propertyId;
  const has = (role) => roles.some((m) => m.role === role && m.propertyId._id === at);
  const myJob = job && (job.vendorId?._id ?? job.vendorId) === user.id;

  const act = (path, method, body, done) => async (values) => {
    await api(path, method, body(values));
    detail.reload();
    return done;
  };
  const progress = (body) => act(`/assignments/${job._id}/progress`, 'PATCH', body, 'Saved');

  return (
    <section>
      <button onClick={back}>Back</button>
      <h2>{order.title}</h2>
      <p>{order.description}</p>
      <Progress status={order.status} />
      <p><span className="pill" data-status={order.status}>{words(order.status)}</span> Next: {nextStep}</p>
      {job && <p>Vendor: {job.vendorId?.name}{job.visit?.start && `. Visit: ${time(job.visit.start)}`}</p>}
      {job?.estimate?.amount && <p>Estimate: ₹{job.estimate.amount} ({job.estimate.status}). {job.estimate.notes}</p>}
      {job?.completionNotes && <p>Work done: {job.completionNotes}</p>}
      {order.accessWindows.map((w) => <p key={w.start}>Access: {time(w.start)} to {time(w.end)}</p>)}

      {has('manager') && ['submitted', 'assigned', 'reopened'].includes(order.status) && <Assign order={order} reload={detail.reload} />}
      {has('manager') && order.status === 'awaiting_approval' && (
        <Form button="Save decision" onSend={act(`/work-orders/${id}/estimate-decision`, 'POST', (v) => v, 'Saved')}>
          <Field label="Estimate" name="decision" as="select">
            <option value="approve">Approve</option>
            <option value="reject">Reject</option>
          </Field>
        </Form>
      )}

      {myJob && order.status === 'assigned' && job.estimate.status !== 'approved' && (
        <Form button="Send estimate" onSend={progress((v) => ({ action: 'estimate', amount: Number(v.amount), notes: v.notes }))}>
          <Field label="Amount (₹)" name="amount" type="number" min="1" />
          <Field label="What it covers" name="notes" as="textarea" minLength={5} />
        </Form>
      )}
      {myJob && ['assigned', 'scheduled'].includes(order.status) && (!job.estimateRequired || job.estimate.status === 'approved') && (
        <Form button="Book visit" onSend={progress((v) => ({ action: 'propose_visit', start: new Date(v.start).toISOString(), end: new Date(v.end).toISOString() }))}>
          <Field label="Visit from (:00 or :30)" name="start" type="datetime-local" />
          <Field label="Visit until" name="end" type="datetime-local" />
        </Form>
      )}
      {myJob && order.status === 'scheduled' && <Form button="Start work" onSend={progress(() => ({ action: 'start' }))} />}
      {myJob && order.status === 'in_progress' && (
        <Form button="Complete work" onSend={progress((v) => ({ action: 'complete', notes: v.notes }))}>
          <Field label="Completion notes" name="notes" as="textarea" minLength={10} />
        </Form>
      )}

      {order.reportedBy === user.id && order.status === 'completed' && (
        <Form button="Send review" onSend={act(`/work-orders/${id}/completion-review`, 'POST', (v) => ({ resolved: v.resolved === 'yes', comment: v.comment }), 'Thank you')}>
          <Field label="Is it fixed?" name="resolved" as="select">
            <option value="yes">Yes</option>
            <option value="no">No, reopen it</option>
          </Field>
          <Field label="Comment" name="comment" required={false} />
        </Form>
      )}

      <h3>Timeline</h3>
      <ol className="timeline">
        {order.timeline.map((t, i) => <li key={i}><strong>{t.text}</strong> <small>{t.by}, {time(t.at)}</small></li>)}
      </ol>
    </section>
  );
}

function Assign({ order, reload }) {
  const members = useLoad(`/properties/${order.propertyId}/members`);
  const vendors = members.data?.members.filter((m) => m.role === 'vendor') ?? [];
  async function send(v) {
    await api(`/work-orders/${order._id}/assignment`, 'POST', {
      vendorUserId: v.vendorUserId,
      estimateRequired: v.estimate === 'yes',
    });
    reload();
    return 'Vendor assigned';
  }
  return (
    <Form button="Assign vendor" onSend={send}>
      <Field label="Vendor" name="vendorUserId" as="select">
        {vendors.map((m) => <option key={m._id} value={m.userId._id}>{m.userId.name}</option>)}
      </Field>
      <Field label="Estimate needed?" name="estimate" as="select">
        <option value="yes">Yes</option>
        <option value="no">No</option>
      </Field>
    </Form>
  );
}

const stages = ['submitted', 'assigned', 'scheduled', 'in_progress', 'completed', 'closed'];

function Progress({ status }) {
  if (status === 'reopened') return <p className="alert">Reopened: the manager will review it again.</p>;
  const at = stages.indexOf(status === 'awaiting_approval' ? 'assigned' : status);
  return (
    <ol className="steps">
      {stages.map((s, i) => (
        <li key={s} className={i <= at ? 'done' : ''} aria-current={i === at ? 'step' : undefined}>{words(s)}</li>
      ))}
    </ol>
  );
}
