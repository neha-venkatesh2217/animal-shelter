//create role and media tables without changing existing records
import db from './db.js';
import { speciesPrefix } from '../src/animalDetails.js';

export async function ensureAccessSchema() {
  //keep editable public identifiers separate from permanent database keys
  const [columns] = await db.query('SHOW COLUMNS FROM animals');
  if (!columns.some(column => column.Field === 'id_prefix')) await db.query('ALTER TABLE animals ADD COLUMN id_prefix CHAR(3) NULL');
  if (!columns.some(column => column.Field === 'id_number')) await db.query('ALTER TABLE animals ADD COLUMN id_number INT UNSIGNED NULL, ADD UNIQUE KEY unique_animal_number (id_number)');
  const [unassigned] = await db.query('SELECT id, species FROM animals WHERE id_prefix IS NULL');
  for (const animal of unassigned) await db.query('UPDATE animals SET id_prefix = ? WHERE id = ?', [speciesPrefix(animal.species), animal.id]);
  await db.query('UPDATE animals SET id_number = id WHERE id_number IS NULL');
  await db.query('CREATE TABLE IF NOT EXISTS animal_id_sequence (id INT PRIMARY KEY, next_number BIGINT UNSIGNED NOT NULL)');
  await db.query('INSERT IGNORE INTO animal_id_sequence (id, next_number) SELECT 1, COALESCE(MAX(id_number), 0) + 1 FROM animals');
  //store reusable filter choices separately from animal records
  await db.query(`CREATE TABLE IF NOT EXISTS animal_options (
    id INT AUTO_INCREMENT PRIMARY KEY,
    kind ENUM('species','breed_type','age') NOT NULL,
    value VARCHAR(100) NOT NULL,
    species VARCHAR(50) NOT NULL DEFAULT '',
    UNIQUE KEY unique_option (kind, species, value)
  )`);
  await db.query(`CREATE TABLE IF NOT EXISTS account_roles (
    user_id INT PRIMARY KEY, role ENUM('staff','owner') NOT NULL
  )`);
  await db.query(`CREATE TABLE IF NOT EXISTS animal_media (
    id INT AUTO_INCREMENT PRIMARY KEY, animal_id INT NOT NULL,
    filename VARCHAR(100) NOT NULL, mime_type VARCHAR(50) NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    INDEX (animal_id)
  )`);
}
