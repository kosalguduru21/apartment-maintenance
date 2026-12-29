import { api } from './api';
import { Status, useLoad } from './ui';

export default function Approvals() {
  const list = useLoad('/approvals');
  const decide = (orderId, decision) => async () => {
    await api(`/work-orders/${orderId}/estimate-decision`, 'POST', { decision }).catch((e) => window.alert(e.message));
    list.reload();
  };
  return (
    <section className="panel">
      <h2>Administrator approvals</h2>
      <Status {...list} />
      {list.data?.approvals.length === 0 && <p>No estimates are waiting for you.</p>}
      <ul>
        {list.data?.approvals.map((a) => (
          <li key={a.orderId} className="line">
            <span><strong>{a.title}</strong><small>{a.property}: {a.notes}</small></span>
            <span>₹{a.amount} (manager limit ₹{a.limit})</span>
            <button onClick={decide(a.orderId, 'approve')}>Approve</button>
            <button className="link" onClick={decide(a.orderId, 'reject')}>Reject</button>
          </li>
        ))}
      </ul>
    </section>
  );
}
