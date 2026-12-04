//open the option form selected from the animal filters
import { useState } from 'react';
import { api } from './AnimalEditor';

const labels = { species: 'species', breed_type: 'breed/type', age: 'age' };
export default function AnimalOptions({ speciesOptions, onAdded, kind, onClose, initialSpecies = '', onBusyChange }) {
  const [value, setValue] = useState('');
  const [species, setSpecies] = useState(initialSpecies);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function save(event) {
    event.preventDefault(); setBusy(true); onBusyChange?.(true); setError('');
    try {
      const option = await api('/api/animal-options', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ kind, value, species }) });
      onAdded(option); onClose();
    } catch (error) { setError(error.message); }
    finally { setBusy(false); onBusyChange?.(false); }
  }
  return <div className="animal-option-tools">
    {kind && <form className="pet-editor" onSubmit={save}>
      <h2>Add {labels[kind]}</h2>
      {error && <p role="alert">{error}</p>}
      <fieldset disabled={busy}>
        {kind === 'breed_type' && <label>Species<input required maxLength={50} list="option-species" value={species} onChange={event => setSpecies(event.target.value)} /><datalist id="option-species">{speciesOptions.filter(item => item !== 'unknown').map(item => <option key={item} value={item} />)}</datalist></label>}
        <label>{kind === 'age' ? 'Age in years (0 means under 1 year)' : labels[kind]}<input autoFocus required type={kind === 'age' ? 'number' : 'text'} min="0" max="200" step="1" maxLength={kind === 'species' ? 50 : 100} value={value} onChange={event => setValue(event.target.value)} /></label>
        <div className="editor-actions"><button type="submit">{busy ? 'Saving…' : 'Save option'}</button><button type="button" onClick={onClose}>Cancel</button></div>
      </fieldset>
    </form>}
  </div>;
}
