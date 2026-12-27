export const BASE = 'http://localhost:5000/api';

export async function login(name) {
  let cookie = '';
  let csrf = '';
  const call = async (path, method = 'GET', body, sendCsrf = true) => {
    const isForm = body instanceof FormData;
    const res = await fetch(BASE + path, {
      method,
      headers: {
        cookie,
        ...(body && !isForm && { 'content-type': 'application/json' }),
        ...(sendCsrf && { 'x-csrf-token': csrf }),
      },
      body: isForm ? body : body && JSON.stringify(body),
    });
    const set = res.headers.get('set-cookie');
    if (set) cookie = set.split(';')[0];
    const data = await res.json().catch(() => ({}));
    if (data.csrfToken) csrf = data.csrfToken;
    return { status: res.status, data };
  };
  const res = await call('/auth/login', 'POST', { email: `seed.${name}@example.com`, password: 'DemoPass123' });
  if (res.status !== 200) throw new Error(`Login failed for ${name}: ${res.data.message}`);
  return call;
}
