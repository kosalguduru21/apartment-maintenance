import { useEffect } from 'react';
import { api } from './api';
import { Field, Form, Status, useLoad } from './ui';

export function Documents({ propertyId }) {
  const path = `/properties/${propertyId}/documents`;
  const list = useLoad(path);
  const busy = list.data?.documents.some((d) => ['extracting', 'embedding'].includes(d.status));
  useEffect(() => {
    if (!busy) return;
    const timer = setInterval(list.reload, 3000);
    return () => clearInterval(timer);
  }, [busy, list.reload]);

  async function send({ title, audience, file }) {
    const body = new FormData();
    body.append('title', title);
    body.append('audience', audience);
    body.append('file', file);
    const data = await api(path, 'POST', body);
    list.reload();
    return data.message;
  }
  const run = (url, method) => () => api(url, method).then(list.reload).catch((e) => alert(e.message));

  return (
    <details>
      <summary>Property documents</summary>
      <Form button="Upload document" onSend={send}>
        <Field label="Title" name="title" minLength={3} />
        <Field label="Who can see it" name="audience" as="select">
          <option value="residents">Residents and managers</option>
          <option value="managers">Managers only</option>
        </Field>
        <Field label="PDF or TXT file" name="file" type="file" accept=".pdf,.txt" />
      </Form>
      <Status {...list} />
      {list.data?.documents.length === 0 && <p>No documents yet.</p>}
      <ul>
        {list.data?.documents.map((d) => (
          <li key={d._id}>
            {d.title} (version {d.version}) <span className="pill">{d.status}</span> {d.error}{' '}
            {d.status === 'failed' && <button onClick={run(`${path}/${d._id}/retry`, 'POST')}>Retry</button>}{' '}
            <button className="link" onClick={run(`${path}/${d._id}`, 'DELETE')}>Delete</button>
          </li>
        ))}
      </ul>
    </details>
  );
}

export function Related({ id }) {
  async function find() {
    const data = await api(`/work-orders/${id}/related`);
    if (!data.related.length) return 'No related reports found. If you just indexed them, try again shortly.';
    return `${data.note} ${data.related.map((r) => `${r.title} (${r.status}, score ${r.score})`).join('; ')}`;
  }
  return <Form key={id} button="Find related reports" onSend={find} />;
}
