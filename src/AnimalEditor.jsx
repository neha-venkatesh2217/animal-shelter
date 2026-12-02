//edit and save the public animal profile fields
import { useState } from 'react';

const labels = { name: 'Name', species: 'Species', age: 'Age (years)', breed_type: 'Breed/type', description: 'Personality and story', ideal_home: 'Ideal home', care_needs: 'Care needs and routine' };
export async function api(url, options = {}) {
  const response = await fetch(url, { ...options, headers: { 'X-Shelter-Request': '1', ...options.headers } });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'Could not complete the request.');
  return data;
}

export default function AnimalEditor({ animal, onSaved, onCancel, formId, beforeSave, onSavingChange }) {
  const [draft, setDraft] = useState(() => Object.fromEntries(Object.keys(labels).map(key => [key, animal[key] ?? ''])));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function save(event) {
    event.preventDefault();
    if (busy) return;
    setBusy(true); onSavingChange?.(true); setError('');
    try {
      await beforeSave?.();
      const saved = await api(`/api/animals/${animal.id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...draft, age: draft.age === '' ? null : Number(draft.age) }) });
      onSaved(saved);
    } catch (error) { setError(error.message); }
    finally { setBusy(false); onSavingChange?.(false); }
  }
  return <form id={formId} className="pet-editor" onSubmit={save}>
    <h2>Edit {animal.name}</h2>
    <p>These details appear on the public animal profile.</p>
    {error && <p role="alert">{error}</p>}
    <fieldset disabled={busy}>
      {Object.entries(labels).map(([key, label]) => <label key={key}>{label}
        {['description', 'ideal_home', 'care_needs'].includes(key)
          ? <textarea rows="4" maxLength={15000} value={draft[key]} onChange={event => setDraft({ ...draft, [key]: event.target.value })} />
          : <input type={key === 'age' ? 'number' : 'text'} min={key === 'age' ? 0 : undefined} max={key === 'age' ? 200 : undefined} step={key === 'age' ? 1 : undefined} maxLength={key === 'species' ? 50 : 100} required={['name', 'species'].includes(key)} value={draft[key]} onChange={event => setDraft({ ...draft, [key]: event.target.value })} />}
      </label>)}
      <div className="editor-actions"><button type="submit">{busy ? 'Saving…' : 'Save changes'}</button><button type="button" onClick={onCancel}>Cancel</button></div>
    </fieldset>
  </form>;
}
