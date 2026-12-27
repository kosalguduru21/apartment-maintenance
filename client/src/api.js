const BASE = 'http://localhost:5000/api';
let csrf = '';

export async function api(path, method = 'GET', body) {
  const isFile = body instanceof FormData;
  const res = await fetch(BASE + path, {
    method,
    credentials: 'include',
    headers: {
      ...(body && !isFile && { 'Content-Type': 'application/json' }),
      ...(method !== 'GET' && { 'X-CSRF-Token': csrf }),
    },
    body: isFile ? body : body && JSON.stringify(body),
  }).catch(() => {
    throw new Error('Cannot reach the server. Check that it is running.');
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const details = data.errors?.map((e) => `${e.field}: ${e.message}`).join(', ');
    throw new Error(details || data.message || 'Request failed');
  }
  if (data.csrfToken) csrf = data.csrfToken;
  return data;
}
