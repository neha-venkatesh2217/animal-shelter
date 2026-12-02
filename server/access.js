//enforce staff and owner permissions on protected requests
import express from 'express';
import crypto from 'node:crypto';
import { mkdir, writeFile, unlink } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import db from './db.js';

const uploads = new URL('../storage/media/', import.meta.url);
const fields = ['name', 'species', 'age', 'breed_type', 'description', 'ideal_home', 'care_needs'];
export async function currentUser(req) {
  if (!req.session.user) return null;
  const [rows] = await db.query('SELECT u.id, u.username, COALESCE(r.role, \'user\') AS role FROM users u LEFT JOIN account_roles r ON r.user_id = u.id WHERE u.id = ?', [req.session.user.id]);
  return rows[0] || null;
}

export function requireRole(...roles) {
  return async (req, res, next) => {
    try {
      const user = await currentUser(req);
      if (!user) return res.status(401).json({ error: 'Please log in.' });
      if (!roles.includes(user.role)) return res.status(403).json({ error: 'You do not have permission to do this.' });
      if (!['GET', 'HEAD'].includes(req.method) && req.get('X-Shelter-Request') !== '1') return res.status(403).json({ error: 'Invalid request.' });
      res.set('Cache-Control', 'no-store');
      req.account = user;
      next();
    } catch { res.status(503).json({ error: 'Could not verify access. Please try again.' }); }
  };
}

export function installAccess(app) {
  const staff = requireRole('staff', 'owner');
  const owner = requireRole('owner');
  app.get('/api/owner/animals', owner, async (req, res) => {
    const [rows] = await db.query('SELECT id, name, species, age, breed_type, description, ideal_home, care_needs FROM animals ORDER BY id');
    res.json(rows);
  });
  app.get('/api/owner/users', owner, async (req, res) => {
    const [rows] = await db.query("SELECT u.id, u.username, u.email, COALESCE(r.role, 'user') AS role FROM users u LEFT JOIN account_roles r ON r.user_id = u.id ORDER BY u.username");
    res.json(rows);
  });
  app.put('/api/owner/users/:id/role', owner, async (req, res) => {
    if (!['user', 'staff'].includes(req.body.role)) return res.status(400).json({ error: 'Choose user or staff.' });
    const connection = await db.getConnection();
    try {
      await connection.beginTransaction();
      const [users] = await connection.query('SELECT id FROM users WHERE id = ? FOR UPDATE', [req.params.id]);
      const [roles] = await connection.query('SELECT role FROM account_roles WHERE user_id = ?', [req.params.id]);
      if (!users.length) { await connection.rollback(); return res.status(404).json({ error: 'Account not found.' }); }
      if (roles[0]?.role === 'owner') { await connection.rollback(); return res.status(403).json({ error: 'Owner access cannot be changed here.' }); }
      if (req.body.role === 'user') await connection.query('DELETE FROM account_roles WHERE user_id = ?', [req.params.id]);
      else await connection.query("INSERT INTO account_roles (user_id, role) VALUES (?, 'staff') ON DUPLICATE KEY UPDATE role = 'staff'", [req.params.id]);
      await connection.commit();
      res.json({ message: 'Permissions saved.' });
    } catch (error) { await connection.rollback(); throw error; }
    finally { connection.release(); }
  });
  app.put('/api/animals/:id', staff, async (req, res) => {
    const values = {};
    for (const field of fields) {
      const value = req.body[field];
      if (field === 'age') {
        if (value !== null && (!Number.isInteger(value) || value < 0 || value > 200)) return res.status(400).json({ error: 'Age must be a whole number from 0 to 200, or blank.' });
      } else if (typeof value !== 'string' || value.length > (field === 'species' ? 50 : ['name', 'breed_type'].includes(field) ? 100 : 15000)) {
        return res.status(400).json({ error: `Invalid or too long ${field.replaceAll('_', ' ')}.` });
      }
      values[field] = typeof value === 'string' ? value.trim() : value;
    }
    if (!values.name || !values.species) return res.status(400).json({ error: 'Name and species are required.' });
    const [existing] = await db.query('SELECT id FROM animals WHERE id = ?', [req.params.id]);
    if (!existing.length) return res.status(404).json({ error: 'Animal not found.' });
    await db.query(`UPDATE animals SET ${fields.map(f => `${f} = ?`).join(', ')} WHERE id = ?`, [...fields.map(f => values[f]), req.params.id]);
    res.json({ id: existing[0].id, ...values });
  });
  app.get('/api/animals/:id/media', async (req, res) => {
    const [rows] = await db.query('SELECT id, mime_type FROM animal_media WHERE animal_id = ? ORDER BY id', [req.params.id]);
    res.json(rows.map(row => ({ ...row, url: `/api/media/${row.id}` })));
  });
  app.get('/api/media/:id', async (req, res) => {
    const [rows] = await db.query('SELECT filename, mime_type FROM animal_media WHERE id = ?', [req.params.id]);
    if (!rows.length) return res.status(404).json({ error: 'Media not found.' });
    res.set('X-Content-Type-Options', 'nosniff');
    res.type(rows[0].mime_type).sendFile(fileURLToPath(new URL(rows[0].filename, uploads)));
  });
  app.post('/api/animals/:id/media', staff, express.raw({ type: ['image/jpeg', 'image/png', 'image/webp', 'video/mp4', 'video/webm'], limit: '25mb' }), async (req, res) => {
    const b = req.body;
    const type = req.get('Content-Type')?.split(';')[0];
    const valid = Buffer.isBuffer(b) && b.length > 12 && (
      (type === 'image/jpeg' && b.subarray(0, 3).equals(Buffer.from([255,216,255]))) ||
      (type === 'image/png' && b.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10]))) ||
      (type === 'image/webp' && b.toString('ascii',0,4) === 'RIFF' && b.toString('ascii',8,12) === 'WEBP') ||
      (type === 'video/mp4' && b.toString('ascii',4,8) === 'ftyp') ||
      (type === 'video/webm' && b.subarray(0,4).equals(Buffer.from([26,69,223,163])))
    );
    if (!valid) return res.status(400).json({ error: 'Upload a JPEG, PNG, WebP, MP4, or WebM file (up to 25 MB).' });
    const [animals] = await db.query('SELECT id FROM animals WHERE id = ?', [req.params.id]);
    if (!animals.length) return res.status(404).json({ error: 'Animal not found.' });
    await mkdir(uploads, { recursive: true });
    const filename = crypto.randomUUID();
    await writeFile(new URL(filename, uploads), b);
    try {
      const [result] = await db.query('INSERT INTO animal_media (animal_id, filename, mime_type) VALUES (?, ?, ?)', [req.params.id, filename, type]);
      res.status(201).json({ id: result.insertId, mime_type: type, url: `/api/media/${result.insertId}` });
    } catch (error) { await unlink(new URL(filename, uploads)); throw error; }
  });
  app.delete('/api/animals/:id/media/:mediaId', staff, async (req, res) => {
    const [rows] = await db.query('SELECT filename FROM animal_media WHERE id = ? AND animal_id = ?', [req.params.mediaId, req.params.id]);
    if (!rows.length) return res.status(404).json({ error: 'Media not found.' });
    await db.query('DELETE FROM animal_media WHERE id = ? AND animal_id = ?', [req.params.mediaId, req.params.id]);
    await unlink(new URL(rows[0].filename, uploads)).catch(() => {});
    res.json({ message: 'Media removed.' });
  });
}
