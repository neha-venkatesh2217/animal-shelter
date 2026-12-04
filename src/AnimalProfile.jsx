import { useEffect, useRef, useState } from "react";
import { formatAge, publicAnimalId } from "./animalDetails";
import AnimalEditor, { api } from './AnimalEditor';
import AnimalMedia from './AnimalMedia';
import AnimalSlideshow from './AnimalSlideshow';

export default function AnimalProfile({ animalId, user }) {
  const canEdit = ['staff', 'owner'].includes(user?.role);
  const [editing, setEditing] = useState(false);
  const [saved, setSaved] = useState(false);
  const [media, setMedia] = useState([]);
  const mediaEditor = useRef(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [mediaDirty, setMediaDirty] = useState(false);
  //confirm deletion before removing the profile and returning to the animal list
  async function deleteAnimal() {
    if (!window.confirm(`Permanently delete ${animal.name}'s profile and all its photos and videos? This cannot be undone.`)) return;
    setSaving(true); setSaveError(''); setSaved(false);
    try {
      await api(`/api/animals/${animal.id}`, { method: 'DELETE' });
      window.location.assign('/#find-an-animal');
    } catch (error) { setSaveError(error.message); setSaving(false); }
  }
  async function saveMedia() {
    setSaving(true); setSaved(false); setSaveError('');
    try { await mediaEditor.current?.savePending(); setSaved(true); }
    catch (error) { setSaveError(error.message); }
    finally { setSaving(false); }
  }
  const [animal, setAnimal] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  //load only the requested animal's public details
  useEffect(() => {
    const controller = new AbortController();
    async function loadProfile() {
      try {
        const response = await fetch(`/api/animals/${encodeURIComponent(animalId)}`, {
          signal: controller.signal,
        });
        if (response.status === 404 || response.status === 400) {
          setError("This animal profile could not be found.");
          return;
        }
        if (!response.ok) throw new Error("Profile request failed");
        setAnimal(await response.json());
      } catch (error) {
        if (error.name !== "AbortError") {
          setError("We couldn't load this profile. Please refresh the page to try again.");
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    loadProfile();
    return () => controller.abort();
  }, [animalId]);

  useEffect(() => {
    document.title = animal ? `${animal.name || "Animal profile"} | Georgia Animal Shelter` : "Animal profile | Georgia Animal Shelter";
    return () => { document.title = "Georgia Animal Shelter"; };
  }, [animal]);

  return (
    <div className="profile-page">
      <a className="back-link" href="/#find-an-animal">&larr; Back to all animals</a>
      {loading && <p className="notice" role="status">Loading animal profile...</p>}
      {error && <div className="notice" role="alert"><h1>Animal profile</h1><p>{error}</p></div>}
      {!loading && !error && animal && (
        <>
        {canEdit && <div className="profile-edit-actions">
          <button className="edit-pet-button" type="button" disabled={saving || editing} onClick={() => { setEditing(true); setSaved(false); setSaveError(''); }}>Edit animal profile</button>
          <button className="edit-pet-button" type={editing ? 'submit' : 'button'} form={editing ? 'animal-profile-editor' : undefined} disabled={saving || (!editing && !mediaDirty)} onClick={editing ? undefined : saveMedia}>{saving ? 'Saving…' : 'Save edit'}</button>
          {user?.role === 'staff' && <button className="edit-pet-button delete-pet-button" type="button" disabled={saving} onClick={deleteAnimal}>Delete animal profile</button>}
        </div>}
        {saveError && <p role="alert">{saveError}</p>}
        {saved && !mediaDirty && !editing && <p role="status">Profile saved.</p>}
        {canEdit && editing && <AnimalEditor animal={animal} canEditId={user?.role === 'staff'} formId="animal-profile-editor" beforeSave={() => mediaEditor.current?.savePending()} onSavingChange={setSaving} onCancel={() => setEditing(false)} onSaved={updated => { setAnimal(updated); setEditing(false); setSaved(true); setSaveError(''); }} />}
        <article className="profile-introduction" aria-labelledby="profile-heading">
          <div className="photo-placeholder">
            <AnimalSlideshow media={media} name={animal.name} />
          </div>
          <div className="profile-details">
            <p className="eyebrow">Meet our animals</p>
            <h1 id="profile-heading">{animal.name || "Name not recorded"}</h1>
            <p className="public-id">Animal ID: {publicAnimalId(animal)}</p>
            <dl className="profile-facts">
              <div><dt>Species</dt><dd>{animal.species || "Not recorded"}</dd></div>
              <div><dt>Breed/type</dt><dd>{animal.breed_type?.trim() || "Not recorded"}</dd></div>
              <div><dt>Age</dt><dd>{formatAge(animal.age)}</dd></div>
            </dl>
          </div>
        </article>
        <AnimalMedia ref={mediaEditor} animalId={animal.id} name={animal.name} canEdit={canEdit} onMediaChange={setMedia} deferred disabled={saving} onDirtyChange={setMediaDirty} />
        <section className="profile-about" aria-labelledby="about-heading">
          <h2 id="about-heading">About {animal.name || "this animal"}</h2>
          <div className="profile-story">
            <h3>Personality and story</h3>
            <p>{animal.description?.trim() || "A description has not been added yet."}</p>
          </div>
          <div className="profile-story">
            <h3>Ideal home</h3>
            <p>{animal.ideal_home?.trim() || "Ideal home information has not been added yet."}</p>
          </div>
          <div className="profile-story">
            <h3>Care needs and routine</h3>
            <p>{animal.care_needs?.trim() || "Care needs and routine information has not been added yet."}</p>
          </div>
        </section>
        </>
      )}
    </div>
  );
}
