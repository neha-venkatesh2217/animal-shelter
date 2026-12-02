//create role and media tables without changing existing records
import db from './db.js';

export async function ensureAccessSchema() {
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
