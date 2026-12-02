//manage pet information and staff permissions for the owner
import { useEffect, useState } from 'react';
import AnimalEditor, { api } from './AnimalEditor';
import AnimalMedia from './AnimalMedia';
import { publicAnimalId } from './animalDetails';

export default function OwnerAccess() {
  const [animals, setAnimals] = useState([]);
  const [users, setUsers] = useState([]);
  const [selected, setSelected] = useState(null);
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    Promise.all([api('/api/owner/animals', { signal: controller.signal }), api('/api/owner/users', { signal: controller.signal })])
      .then(([pets, accounts]) => { setAnimals(pets); setUsers(accounts); })
      .catch(error => { if (error.name !== 'AbortError') setError(error.message); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, []);
  async function changeRole(user, role) {
    setBusy(true); setError(''); setStatus('');
    try {
      await api(`/api/owner/users/${user.id}/role`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ role }) });
      setUsers(items => items.map(item => item.id === user.id ? { ...item, role } : item));
      setStatus(`Permissions saved for ${user.username}.`);
    } catch (error) { setError(error.message); }
    finally { setBusy(false); }
  }
  return <section className="owner-page">
    <h1>Owner access</h1>
    <p>Manage all animal information and assign or remove staff privileges.</p>
    {loading && <p role="status">Loading owner information…</p>}
    {error && <p className="notice" role="alert">{error}</p>}
    {status && <p role="status">{status}</p>}
    <h2>All pets</h2>
    {!loading && !error && !animals.length && <p>No animals listed yet.</p>}
    <div className="owner-pets">{animals.map(animal => <article key={animal.id}>
      <h3>{animal.name} <small>{publicAnimalId(animal.id)}</small></h3>
      <dl>{[['Species', 'species'], ['Age', 'age'], ['Breed/type', 'breed_type'], ['Description', 'description'], ['Ideal home', 'ideal_home'], ['Care needs', 'care_needs']].map(([label, key]) => <div key={key}><dt>{label}</dt><dd>{animal[key] ?? 'Not recorded'}</dd></div>)}</dl>
      <a href={`/?animal=${animal.id}`}>View public profile</a>{' '}
      <button type="button" onClick={() => { setSelected(animal.id); setStatus(''); }}>Edit pet</button>
      {selected === animal.id && <AnimalEditor key={animal.id} animal={animal} onCancel={() => setSelected(null)} onSaved={saved => { setAnimals(items => items.map(item => item.id === saved.id ? saved : item)); setSelected(null); setStatus('Pet details saved.'); }} />}
      <AnimalMedia animalId={animal.id} name={animal.name} canEdit />
    </article>)}</div>
    <h2>Staff privileges</h2>
    <p>Staff can edit pet details and media. Regular users and visitors can only view them.</p>
    <div className="owner-users">{users.map(user => <div className="owner-user" key={user.id}>
      <span><strong>{user.username}</strong><br />{user.email}</span>
      {user.role === 'owner' ? <strong>Owner</strong> : <label>Access for {user.username}<select value={user.role} disabled={busy} onChange={event => changeRole(user, event.target.value)}><option value="user">Regular user</option><option value="staff">Staff</option></select></label>}
    </div>)}</div>
  </section>;
}
