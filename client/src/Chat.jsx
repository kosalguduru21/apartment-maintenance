import { api } from './api';
import { Field, Form, Status, useLoad } from './ui';

export default function Chat({ property }) {
  const history = useLoad(`/maintenance-chat/${property._id}`);
  async function send({ question }) {
    await api('/maintenance-chat', 'POST', { propertyId: property._id, question });
    history.reload();
    return '';
  }
  return (
    <details>
      <summary>Ask about maintenance policy: {property.name}</summary>
      <Status {...history} />
      {history.data?.messages.length === 0 && <p>Ask who is responsible for a repair.</p>}
      {history.data?.messages.map((m, i) => (
        <div key={i}>
          <p><strong>{m.role === 'user' ? 'You' : 'Assistant'}:</strong> {m.text}</p>
          {m.sources?.map((s, j) => <small key={j}>Source: {s.title}, version {s.version}, page {s.page}. </small>)}
        </div>
      ))}
      <Form button="Ask" onSend={send}>
        <Field label="Your question" name="question" minLength={3} maxLength={500} />
      </Form>
    </details>
  );
}
