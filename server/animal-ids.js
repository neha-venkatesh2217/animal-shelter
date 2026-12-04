//allocate public numbers under a database lock so simultaneous saves cannot collide
import { speciesPrefix } from '../src/animalDetails.js';

export async function saveAnimal(db, { id, values, fields, role, prefix, number }) {
  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();
    const [sequence] = await connection.query('SELECT next_number FROM animal_id_sequence WHERE id = 1 FOR UPDATE');
    let existing;
    if (id != null) {
      const [rows] = await connection.query('SELECT id, id_prefix, id_number FROM animals WHERE id = ? FOR UPDATE', [id]);
      existing = rows[0];
      if (!existing) throw Object.assign(new Error('Animal not found.'), { status: 404 });
    }
    const changing = prefix !== undefined || number !== undefined;
    if (changing && role !== 'staff') throw Object.assign(new Error('Only staff can change animal IDs.'), { status: 403 });
    const idPrefix = prefix === undefined ? (existing?.id_prefix || speciesPrefix(values.species)) : prefix;
    const idNumber = number === undefined ? (existing?.id_number ?? Number(sequence[0].next_number)) : number;
    if (!/^[A-Z]{3}$/.test(idPrefix) || !Number.isInteger(idNumber) || idNumber < 1 || idNumber > 2147483647) throw Object.assign(new Error('Use three letters and a whole number from 1 to 2147483647.'), { status: 400 });
    const [duplicates] = await connection.query('SELECT id FROM animals WHERE id_number = ? AND id <> ?', [idNumber, existing?.id || 0]);
    if (duplicates.length) throw Object.assign(new Error('That animal number is already in use. Choose another number.'), { status: 409 });
    let animalId = existing?.id;
    if (existing) {
      await connection.query(`UPDATE animals SET ${fields.map(field => `${field} = ?`).join(', ')}, id_prefix = ?, id_number = ? WHERE id = ?`, [...fields.map(field => values[field]), idPrefix, idNumber, animalId]);
    } else {
      const [result] = await connection.query(`INSERT INTO animals (${fields.join(', ')}, id_prefix, id_number) VALUES (${[...fields, 'id_prefix', 'id_number'].map(() => '?').join(', ')})`, [...fields.map(field => values[field]), idPrefix, idNumber]);
      animalId = result.insertId;
    }
    await connection.query('UPDATE animal_id_sequence SET next_number = GREATEST(next_number, ?) WHERE id = 1', [idNumber + 1]);
    await connection.commit();
    return { id: animalId, ...values, id_prefix: idPrefix, id_number: idNumber };
  } catch (error) {
    await connection.rollback();
    if (error.code === 'ER_DUP_ENTRY') throw Object.assign(new Error('That animal number is already in use.'), { status: 409 });
    throw error;
  } finally { connection.release(); }
}
