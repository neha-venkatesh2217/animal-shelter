//edit and save the public animal profile fields
import { useEffect, useId, useState } from 'react';
import { publicAnimalId, speciesPrefix } from './animalDetails';

const labels = { name: 'Name', species: 'Species', age: 'Age (years)', breed_type: 'Breed/type', description: 'Personality and story', ideal_home: 'Ideal home', care_needs: 'Care needs and routine' };
export async function api(url, options = {}) {
  const response = await fetch(url, { ...options, headers: { 'X-Shelter-Request': '1', ...options.headers } });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'Could not complete the request.');
  return data;
}

export default function AnimalEditor({ animal, onSaved, onCancel, formId, beforeSave, onSavingChange, canEditId = false }) {
  const creating = animal.id == null;
  const [draft, setDraft] = useState(() => Object.fromEntries(Object.keys(labels).map(key => [key, animal[key] ?? ''])));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [options, setOptions] = useState([]);
  const optionId = useId();
  const [prefix, setPrefix] = useState(null);
  const [number, setNumber] = useState(null);
  const [nextNumber, setNextNumber] = useState(null);
  const defaultPrefix = creating || draft.species !== (animal.species ?? '') ? speciesPrefix(draft.species) : animal.id_prefix || speciesPrefix(draft.species);
  useEffect(() => {
    if (!creating) return;
    const controller = new AbortController();
    api('/api/animal-id-next', { signal: controller.signal }).then(data => setNextNumber(data.number)).catch(() => {});
    return () => controller.abort();
  }, [creating]);
  //offer saved choices while keeping existing free text fields editable
  useEffect(() => {
    const controller = new AbortController();
    api('/api/animal-options', { signal: controller.signal }).then(setOptions).catch(() => {});
    return () => controller.abort();
  }, []);
  function suggestions(key) {
    return [...new Set(options.filter(option => option.kind === key && (key !== 'breed_type' || option.species === draft.species.trim().toLowerCase())).map(option => option.value)
      .concat(key === 'species' ? options.filter(option => option.kind === 'breed_type').map(option => option.species) : []))];
  }
  async function save(event) {
    event.preventDefault();
    if (busy) return;
    setBusy(true); onSavingChange?.(true); setError('');
    try {
      await beforeSave?.();
      const identifier = canEditId ? {
        ...(prefix !== null || (!creating && draft.species !== animal.species) ? { id_prefix: prefix ?? defaultPrefix } : {}),
        ...(number !== null && number !== '' ? { id_number: Number(number) } : {})
      } : {};
      const saved = await api(creating ? '/api/animals' : `/api/animals/${animal.id}`, { method: creating ? 'POST' : 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...draft, ...identifier, age: draft.age === '' ? null : Number(draft.age) }) });
      onSaved(saved);
    } catch (error) { setError(error.message); }
    finally { setBusy(false); onSavingChange?.(false); }
  }
  return <form id={formId} className="pet-editor" onSubmit={save}>
    <h2>{creating ? 'Add animal profile' : `Edit ${animal.name}`}</h2>
    <p>These details appear on the public animal profile.</p>
    {creating && <p>Start with the animal’s name and species. You can add photos and videos after creating the profile.</p>}
    {error && <p role="alert">{error}</p>}
    <fieldset disabled={busy}>
      {canEditId ? <div className="animal-id-fields">
        <label>Animal ID prefix<input value={prefix ?? defaultPrefix} onChange={event => setPrefix(event.target.value.toUpperCase())} pattern="[A-Z]{3}" minLength={3} maxLength={3} required /></label>
        <label>Animal ID number<input type="number" min="1" max="2147483647" step="1" value={number ?? (creating ? '' : animal.id_number ?? animal.id)} placeholder={creating ? (nextNumber ? String(nextNumber).padStart(4, '0') : 'Assigned on save') : undefined} onChange={event => setNumber(event.target.value)} required={!creating} /></label>
        <p>{creating ? 'Leave the number blank to assign the next available number when saved.' : `Current ID: ${publicAnimalId(animal)}`}</p>
        <button type="button" onClick={() => setPrefix(speciesPrefix(draft.species))}>Use species prefix</button>
      </div> : null}
      {Object.entries(labels).map(([key, label]) => <label key={key}>{label}
        {['description', 'ideal_home', 'care_needs'].includes(key)
          ? <textarea rows="4" maxLength={15000} value={draft[key]} onChange={event => setDraft({ ...draft, [key]: event.target.value })} />
          : <input list={['species', 'breed_type', 'age'].includes(key) ? `${optionId}-${key}` : undefined} type={key === 'age' ? 'number' : 'text'} min={key === 'age' ? 0 : undefined} max={key === 'age' ? 200 : undefined} step={key === 'age' ? 1 : undefined} maxLength={key === 'species' ? 50 : 100} required={['name', 'species'].includes(key)} value={draft[key]} onChange={event => setDraft({ ...draft, [key]: event.target.value })} />}
        {['species', 'breed_type', 'age'].includes(key) && <datalist id={`${optionId}-${key}`}>{suggestions(key).map(value => <option key={value} value={value} />)}</datalist>}
      </label>)}
      <div className="editor-actions"><button type="submit">{busy ? 'Saving…' : creating ? 'Create profile' : 'Save changes'}</button><button type="button" onClick={onCancel}>Cancel</button></div>
    </fieldset>
  </form>;
}
