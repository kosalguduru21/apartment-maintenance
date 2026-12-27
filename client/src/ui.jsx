import { useCallback, useEffect, useState } from 'react';
import { api } from './api';

export function useLoad(path) {
  const [state, setState] = useState({ data: null, error: '' });
  const load = useCallback(() => {
    api(path)
      .then((data) => setState({ data, error: '' }))
      .catch((e) => setState({ data: null, error: e.message }));
  }, [path]);
  useEffect(load, [load]);
  return { ...state, reload: load };
}

export function Status({ error, reload, data }) {
  if (error) return <p className="error">{error} <button onClick={reload}>Try again</button></p>;
  if (!data) return <p>Loading…</p>;
  return null;
}

// A form that sends its fields and shows the result or the error
export function Form({ button, onSend, children }) {
  const [message, setMessage] = useState({});
  const [busy, setBusy] = useState(false);
  async function submit(event) {
    event.preventDefault();
    const form = event.currentTarget;
    setBusy(true);
    setMessage({});
    try {
      const text = await onSend(Object.fromEntries(new FormData(form)));
      form.reset();
      setMessage({ ok: text });
    } catch (e) {
      setMessage({ error: e.message });
    }
    setBusy(false);
  }
  return (
    <form onSubmit={submit}>
      {children}
      <button disabled={busy}>{busy ? 'Sending…' : button}</button>
      {message.ok && <p className="ok">{message.ok}</p>}
      {message.error && <p className="error">{message.error}</p>}
    </form>
  );
}

export const Field = ({ label, as: Tag = 'input', ...props }) => (
  <label>{label}<Tag required {...props} /></label>
);
export const words = (status) => status.replaceAll('_', ' ');
export const time = (value) => new Date(value).toLocaleString();
