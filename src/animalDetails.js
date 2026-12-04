//display the editable public identifier without changing profile links
export function speciesPrefix(species) {
  return (String(species || '').replace(/[^a-z]/gi, '').toUpperCase() + 'XXX').slice(0, 3);
}

export function publicAnimalId(animal) {
  return `${animal.id_prefix || speciesPrefix(animal.species)}-${String(animal.id_number ?? animal.id).padStart(4, "0")}`;
}

export function formatAge(age) {
  if (age === null || age === undefined || age === "") return "Not recorded";
  if (Number(age) === 0) return "Under 1 year";
  return `${age} ${Number(age) === 1 ? "year" : "years"}`;
}
