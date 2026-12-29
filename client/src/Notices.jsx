import { Status, useLoad, time } from './ui';

// Read-only: shows the public community details and notices
export default function Notices() {
  const info = useLoad('/community-info');
  const notices = useLoad('/notices');
  return (
    <details>
      <summary>Community notices and contacts</summary>
      <Status {...info} />
      {info.data?.communities.map((c) => (
        <div key={c.name}>
          <h3>{c.name}</h3>
          <p>Office hours: {c.officeHours}</p>
          <p>{c.contacts.map((x) => `${x.label}: ${x.value}`).join(', ')}</p>
          <p className="alert">Emergency: {c.emergencyContacts.map((x) => `${x.label} ${x.value}`).join(', ')}</p>
        </div>
      ))}
      <h3>Notices</h3>
      <Status {...notices} />
      {notices.data?.notices.length === 0 && <p>No notices yet.</p>}
      {notices.data?.notices.map((n, i) => (
        <article key={i}>
          <strong>{n.title}</strong> <small>{n.propertyId?.name}, {time(n.createdAt)}</small>
          <p>{n.body}</p>
        </article>
      ))}
    </details>
  );
}
