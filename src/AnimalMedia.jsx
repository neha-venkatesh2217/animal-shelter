//preview upload and remove animal media with staff permissions
import { useEffect, useImperativeHandle, useRef, useState } from 'react';
import { api } from './AnimalEditor';

export default function AnimalMedia({ animalId, name, canEdit, onMediaChange, ref, deferred = false, disabled = false, onDirtyChange }) {
  const [media, setMedia] = useState([]);
  const [removed, setRemoved] = useState([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const saving = useRef(false);
  const previews = useRef(new Set());
  const dirty = removed.length > 0 || media.some(item => item.file);
  useEffect(() => { onMediaChange?.(media); }, [media, onMediaChange]);
  useEffect(() => { onDirtyChange?.(dirty); }, [dirty, onDirtyChange]);
  useEffect(() => {
    const urls = previews.current;
    return () => { urls.forEach(url => URL.revokeObjectURL(url)); urls.clear(); };
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    api('/api/animals/' + animalId + '/media', { signal: controller.signal }).then(setMedia).catch(error => { if (error.name !== 'AbortError') setError(error.message); }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [animalId]);

  async function uploadFile(file) {
    return api('/api/animals/' + animalId + '/media', { method: 'POST', headers: { 'Content-Type': file.type || 'application/octet-stream' }, body: file });
  }
  async function savePending() {
    if (saving.current) throw new Error('Please wait for the current upload to finish.');
    saving.current = true; setBusy(true); setError('');
    try {
      for (const item of media.filter(item => item.file)) {
        const saved = await uploadFile(item.file);
        setMedia(items => items.map(current => current.id === item.id ? saved : current));
      }
      for (const id of removed) {
        await api('/api/animals/' + animalId + '/media/' + id, { method: 'DELETE' });
        setRemoved(ids => ids.filter(value => value !== id));
      }
    } catch (error) { setError(error.message); throw error; }
    finally { saving.current = false; setBusy(false); }
  }
  useImperativeHandle(ref, () => ({ savePending }));

  async function upload(event) {
    const files = Array.from(event.target.files);
    event.target.value = '';
    if (!files.length) return;
    setError('');
    const allowed = ['image/jpeg', 'image/png', 'image/webp', 'video/mp4', 'video/webm'];
    if (files.some(file => file.size > 25 * 1024 * 1024 || !allowed.includes(file.type))) {
      setError('Choose JPEG, PNG, WebP, MP4 or WebM files, each no larger than 25 MB.'); return;
    }
    if (deferred) {
      const items = files.map(file => {
        const url = URL.createObjectURL(file); previews.current.add(url);
        return { id: crypto.randomUUID(), url, mime_type: file.type, file };
      });
      setMedia(current => [...current, ...items]);
      return;
    }
    setBusy(true);
    try {
      for (const file of files) {
        const item = await uploadFile(file);
        setMedia(items => [...items, item]);
      }
    } catch (error) { setError(error.message); }
    finally { setBusy(false); }
  }
  async function remove(item) {
    if (!window.confirm('Remove this image or video from the animal profile?')) return;
    if (deferred) {
      setMedia(items => items.filter(current => current.id !== item.id));
      if (!item.file) setRemoved(ids => [...ids, item.id]);
      return;
    }
    setBusy(true); setError('');
    try { await api('/api/animals/' + animalId + '/media/' + item.id, { method: 'DELETE' }); setMedia(items => items.filter(current => current.id !== item.id)); }
    catch (error) { setError(error.message); }
    finally { setBusy(false); }
  }
  if (!canEdit && !media.length && !error) return null;
  return <section className="pet-media" aria-label={'Photos and videos of ' + name}>
    <h2>Photos and videos</h2>
    {error && <p role="alert">{error}</p>}
    <div className="media-grid">{media.map((item, index) => <div key={item.id}>
      {item.mime_type.startsWith('image/') ? <img src={item.url} alt={name + ', photo ' + (index + 1)} loading="lazy" /> : <video src={item.url} controls preload="metadata" aria-label={name + ', video ' + (index + 1)} />}
      {canEdit && <button type="button" disabled={busy || disabled} onClick={() => remove(item)}>Remove {item.mime_type.startsWith('image/') ? 'image' : 'video'}</button>}
    </div>)}</div>
    {canEdit && <label className="upload-control">Add images or videos
      <input type="file" multiple accept="image/jpeg,image/png,image/webp,video/mp4,video/webm" disabled={busy || disabled || loading} onChange={upload} />
      <small>JPEG, PNG, WebP, MP4 or WebM. Maximum 25 MB per file.</small>
    </label>}
    {canEdit && deferred && dirty && <p role="status">Media changes are ready. Press Save edit to publish them.</p>}
    {busy && <p role="status">Saving media?</p>}
  </section>;
}
