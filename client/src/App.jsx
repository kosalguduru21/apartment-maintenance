import { useEffect, useState } from 'react';

export default function App() {
  const [status, setStatus] = useState('Checking...');

  useEffect(() => {
    fetch('http://localhost:5000/api/health')
      .then((res) => res.json())
      .then((data) => setStatus(`Server: ${data.server}, Database: ${data.database}`))
      .catch(() => setStatus('Cannot reach the server'));
  }, []);

  return (
    <main>
      <h1>Apartment Maintenance</h1>
      <p>{status}</p>
    </main>
  );
}