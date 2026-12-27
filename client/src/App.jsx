import { useEffect, useState } from 'react';
import { api } from './api';
import Auth from './Auth';
import Chat from './Chat';
import { Field, Form } from './ui';
import Schedule from './Schedule';
import Detail from './Detail';
import { Documents, Related } from './Documents';
import { Invite, NewRequest, OrderList, VendorJobs } from './Requests';

export default function App() {
  const [session, setSession] = useState(undefined);
  const [openId, setOpenId] = useState(null);

  async function load() {
    try {
      const { user } = await api('/auth/me');
      const { memberships } = await api('/memberships/mine');
      setSession({ user, memberships });
    } catch {
      setSession(null);
    }
  }
  useEffect(() => { load(); }, []);

  if (session === undefined) return <main><p>Loading…</p></main>;
  if (!session) return <Auth onLogin={load} />;

  const { user, memberships } = session;
  const of = (role) => memberships.filter((m) => m.role === role);
  async function logout() {
    await api('/auth/logout', 'POST').catch(() => {});
    setOpenId(null);
    setSession(null);
  }

  return (
    <main>
      <header>
        <h1>Apartment Maintenance</h1>
        <span>{user.name}</span>
        <button onClick={logout}>Log out</button>
      </header>
      <details>
        <summary>Change password</summary>
        <Form button="Change password" onSend={async (v) => (await api('/auth/change-password', 'POST', v)).message}>
          <Field label="Current password" name="currentPassword" type="password" />
          <Field label="New password" name="newPassword" type="password" minLength={8} />
        </Form>
      </details>
      {openId ? (
        <>
          <Detail id={openId} user={user} roles={memberships} back={() => setOpenId(null)} />
          {of('manager').length > 0 && <Related id={openId} />}
        </>
      ) : (
        <>
          {memberships.length === 0 && <p>You have no property access yet. Ask your manager for an invitation.</p>}
          {of('manager').map((m) => (
            <section key={m._id}>
              <h2>Managing {m.propertyId.name}</h2>
              <Invite propertyId={m.propertyId._id} />
              <Documents propertyId={m.propertyId._id} />
              <Schedule propertyId={m.propertyId._id} />
            </section>
          ))}
          {[...of('manager'), ...of('resident')].map((m) => <Chat key={'chat' + m._id} property={m.propertyId} />)}
          {of('resident').map((m) => <NewRequest key={m._id} home={m} open={setOpenId} />)}
          {(of('manager').length > 0 || of('resident').length > 0) && <OrderList open={setOpenId} />}
          {of('vendor').length > 0 && <VendorJobs open={setOpenId} />}
        </>
      )}
    </main>
  );
}
