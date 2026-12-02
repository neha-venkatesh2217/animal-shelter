//show animal photos with looping previous and next controls
import { useState } from 'react';

export default function AnimalSlideshow({ media = [], name }) {
  const images = media.filter(item => item.mime_type.startsWith('image/'));
  const [selected, setSelected] = useState(null);
  const index = Math.max(0, images.findIndex(item => item.id === selected));
  if (!images.length) return <><span className="photo-symbol" aria-hidden="true">&#9825;</span><span>Photo not yet available</span></>;
  const move = direction => setSelected(images[(index + direction + images.length) % images.length].id);
  return <div className="animal-slideshow" role="region" aria-label={`Photos of ${name}`}>
    <img src={images[index].url} alt={`${name}, photo ${index + 1} of ${images.length}`} />
    {images.length > 1 && <div className="slideshow-controls">
      <button type="button" aria-label={`Previous photo of ${name}`} onClick={() => move(-1)}>Previous</button>
      <span role="status" aria-live="polite">{index + 1} / {images.length}</span>
      <button type="button" aria-label={`Next photo of ${name}`} onClick={() => move(1)}>Next</button>
    </div>}
  </div>;
}
