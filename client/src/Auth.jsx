import { useState } from 'react';
import { api } from './api';
import { Field, Form } from './ui';

const screens = {
  login: { title: 'Log in', fields: ['email', 'password'] },
  register: { title: 'Create account', fields: ['name', 'email', 'password'] },
  'verify-email': { title: 'Verify email', fields: ['token'] },
  'forgot-password': { title: 'Forgot password', fields: ['email'] },
  'reset-password': { title: 'Reset password', fields: ['token', 'password'] },
};
const labels = { name: 'Name', email: 'Email', password: 'Password', token: 'Token from your email' };

export default function Auth({ onLogin }) {
  const [screen, setScreen] = useState('login');
  async function send(values) {
    const data = await api(`/auth/${screen}`, 'POST', values);
    if (screen === 'login') onLogin();
    return data.message;
  }
  return (
    <main className="narrow">
      <h1>Apartment Maintenance</h1>
      <h2>{screens[screen].title}</h2>
      <Form key={screen} button={screens[screen].title} onSend={send}>
        {screens[screen].fields.map((f) => (
          <Field key={f} name={f} label={labels[f]} type={f === 'password' ? 'password' : f === 'email' ? 'email' : 'text'} />
        ))}
      </Form>
      <nav>
        {Object.keys(screens).filter((s) => s !== screen).map((s) => (
          <button key={s} className="link" onClick={() => setScreen(s)}>{screens[s].title}</button>
        ))}
      </nav>
    </main>
  );
}
