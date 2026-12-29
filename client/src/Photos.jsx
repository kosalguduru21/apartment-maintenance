import { api } from './api';
import { Field, Form, Status, useLoad } from './ui';

export default function Photos({ id }) {
  const list = useLoad(`/work-orders/${id}/photos`);
  async function send({ photo }) {
    const body = new FormData();
    body.append('photo', photo);
    const data = await api(`/work-orders/${id}/photos`, 'POST', body);
    list.reload();
    return data.message;
  }
  return (
    <section>
      <h3>Completion photos</h3>
      <Status {...list} />
      {list.data?.photos.length === 0 && <p>No photos yet.</p>}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
        {list.data?.photos.map((p) => (
          <img key={p} src={`http://localhost:5000/api/work-orders/${id}/photos/${p}`} alt="Work evidence"
            style={{ width: 180, height: 140, objectFit: 'cover', borderRadius: 10 }} />
        ))}
      </div>
      {list.data?.canUpload && (
        <Form button="Add photo" onSend={send}>
          <Field label="JPG or PNG, up to 2 MB" name="photo" type="file" accept="image/jpeg,image/png" />
        </Form>
      )}
    </section>
  );
}
