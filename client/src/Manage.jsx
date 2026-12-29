import { useState } from 'react';
import { api } from './api';
import { Documents } from './Documents';
import { Invite } from './Requests';
import Schedule from './Schedule';
import { Field, Form, Status, useLoad, words } from './ui';
import './manage.css';

const tabs = ['Overview', 'People', 'Units', 'Community', 'Documents', 'Scheduling'];
const groups = [
  ['New', ['submitted']],
  ['In progress', ['assigned', 'scheduled', 'in_progress']],
  ['Needs approval', ['awaiting_approval']],
  ['To be reviewed', ['completed']],
  ['Reopened', ['reopened']],
  ['Closed', ['closed']],
];

export default function Manage({ property, open }) {
  const [tab, setTab] = useState('Overview');
  const id = property._id;
  return (
    <section className="panel">
      <h2>{property.name}</h2>
      <div className="tabs" role="tablist">
        {tabs.map((t) => (
          <button key={t} role="tab" aria-selected={t === tab} onClick={() => setTab(t)}>{t}</button>
        ))}
      </div>
      {tab === 'Overview' && <Overview id={id} open={open} />}
      {tab === 'People' && <><Invite propertyId={id} /><People id={id} /></>}
      {tab === 'Units' && <Units id={id} />}
      {tab === 'Community' && <Community property={property} />}
      {tab === 'Documents' && <Documents propertyId={id} />}
      {tab === 'Scheduling' && <Schedule propertyId={id} />}
    </section>
  );
}

function Overview({ id, open }) {
  const list = useLoad('/work-orders');
  const [picked, setPicked] = useState('New');
  if (!list.data) return <Status {...list} />;
  const mine = list.data.workOrders.filter((o) => o.propertyId === id);
  const of = (statuses) => mine.filter((o) => statuses.includes(o.status));
  const shown = of(groups.find(([name]) => name === picked)[1]);
  const emergencies = mine.filter((o) => o.urgency === 'emergency' && o.status !== 'closed').length;
  return (
    <>
      {emergencies > 0 && <p className="alert">{emergencies} emergency request(s) not closed</p>}
      <div className="cards">
        {groups.map(([name, statuses]) => (
          <button key={name} className="card" aria-pressed={name === picked} onClick={() => setPicked(name)}>
            <b>{of(statuses).length}</b>{name}
          </button>
        ))}
      </div>
      <Categories orders={mine} />
      <h3>{picked}</h3>
      {shown.length === 0 && <p>No requests here.</p>}
      <ul>
        {shown.map((o) => (
          <li key={o._id} className={o.urgency === 'emergency' ? 'urgent' : ''}>
            <button className="row" onClick={() => open(o._id)}>
              <strong>{o.title}</strong><span className="pill" data-status={o.status}>{words(o.status)}</span>
            </button>
          </li>
        ))}
      </ul>
    </>
  );
}

function People({ id }) {
  const list = useLoad(`/properties/${id}/members`);
  async function remove(member) {
    if (!window.confirm(`Remove ${member.userId.name}'s access?`)) return;
    await api(`/memberships/${member._id}`, 'DELETE').catch((e) => window.alert(e.message));
    list.reload();
  }
  return (
    <>
      <Status {...list} />
      <ul>
        {list.data?.members.map((m) => (
          <li key={m._id} className="line">
            <span><strong>{m.userId.name}</strong><small>{m.userId.email}</small></span>
            <span className="pill">{m.role}{m.unitId && ` ${m.unitId.number}`}</span>
            {m.role !== 'manager' && <button className="link" onClick={() => remove(m)}>Remove access</button>}
          </li>
        ))}
      </ul>
    </>
  );
}

function Units({ id }) {
  const list = useLoad(`/properties/${id}/units`);
  return (
    <>
      <Form button="Add unit" onSend={async (v) => {
        await api(`/properties/${id}/units`, 'POST', v);
        list.reload();
        return 'Unit added';
      }}>
        <Field label="Unit number" name="number" placeholder="A-103" />
      </Form>
      <Status {...list} />
      <div className="chips">{list.data?.units.map((u) => <span key={u._id}>{u.number}</span>)}</div>
    </>
  );
}

function Community({ property }) {
  const info = useLoad('/community-info');
  if (!info.data) return <Status {...info} />;
  const now = info.data.communities.find((c) => c.name === property.name);
  const path = `/properties/${property._id}`;
  return (
    <>
      <h3>Contacts and office hours</h3>
      <Form button="Save details" onSend={async (v) => {
        await api(`${path}/info`, 'PUT', {
          officeHours: v.officeHours,
          contacts: [{ label: 'Office', value: v.office }],
          emergencyContacts: [{ label: v.label, value: v.phone }],
          published: true,
        });
        info.reload();
        return 'Saved and published';
      }}>
        <Field label="Office hours" name="officeHours" defaultValue={now?.officeHours} />
        <Field label="Office phone or email" name="office" defaultValue={now?.contacts[0]?.value} />
        <Field label="Emergency contact name" name="label" defaultValue={now?.emergencyContacts[0]?.label} />
        <Field label="Emergency number" name="phone" defaultValue={now?.emergencyContacts[0]?.value} />
      </Form>
      <h3>Post a notice</h3>
      <Form button="Post notice" onSend={async (v) => {
        await api(`${path}/notices`, 'POST', { title: v.title, body: v.body, public: v.public === 'yes' });
        return 'Notice posted';
      }}>
        <Field label="Title" name="title" minLength={3} />
        <Field label="Message" name="body" as="textarea" minLength={3} />
        <Field label="Show to the public?" name="public" as="select">
          <option value="yes">Yes</option>
          <option value="no">No</option>
        </Field>
      </Form>
    </>
  );
}

function Categories({ orders }) {
  const counts = {};
  orders.forEach((o) => { counts[o.category] = (counts[o.category] ?? 0) + 1; });
  const rows = Object.entries(counts).sort((a, b) => b[1] - a[1]);
  if (!rows.length) return null;
  return (
    <>
      <h3>Requests by type</h3>
      {rows.map(([name, count]) => (
        <div key={name} className="bar">
          <span>{name}</span>
          <i style={{ width: `${(count / rows[0][1]) * 60}%` }} />
          <b>{count}</b>
        </div>
      ))}
    </>
  );
}
