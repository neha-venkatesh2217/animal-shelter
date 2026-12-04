import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import express from "express";
import db from "./db.js";

test("login creates a session and logout removes access to the profile", async () => {
  //use an in-memory account without reading or writing real users
  const password = crypto.randomBytes(24).toString("hex");
  const username = 'test <script>alert("x")</script>';
  const salt = crypto.randomBytes(16).toString("hex");
  const passwordHash = crypto.pbkdf2Sync(password, salt, 600000, 64, "sha512").toString("hex");
  const originalQuery = db.query;
  const originalListen = express.application.listen;
  const originalGetConnection = db.getConnection;
  let targetRole = 'user';
  let nextAnimalNumber = 3;
  let deletedAnimal = false;
  let deletedAnimalMedia = false;
  db.getConnection = async () => ({
    beginTransaction: async () => {}, commit: async () => {}, rollback: async () => {}, release: () => {},
    query: async (sql, values) => {
      if (sql === 'SELECT next_number FROM animal_id_sequence WHERE id = 1 FOR UPDATE') return [[{ next_number: nextAnimalNumber }]];
      if (sql === 'SELECT id, id_prefix, id_number FROM animals WHERE id = ? FOR UPDATE') return [[{ id: 1, id_prefix: 'DOG', id_number: 1 }]];
      if (sql === 'SELECT id FROM animals WHERE id_number = ? AND id <> ?') return [values[0] === 99 ? [{ id: 99 }] : []];
      if (sql.startsWith('INSERT INTO animals (')) { createdAnimals.push(values); return [{ insertId: 100 + createdAnimals.length }]; }
      if (sql.startsWith('UPDATE animals SET')) { edited = true; return [{ affectedRows: 1 }]; }
      if (sql.startsWith('UPDATE animal_id_sequence')) { nextAnimalNumber = Math.max(nextAnimalNumber, values[0]); return [{}]; }
      if (sql === 'SELECT id FROM animals WHERE id = ? FOR UPDATE') return [values[0] === '404' ? [] : [{ id: 1 }]];
      if (sql === 'SELECT filename FROM animal_media WHERE animal_id = ?') return [[]];
      if (sql === 'DELETE FROM animal_media WHERE animal_id = ?') { deletedAnimalMedia = true; return [{}]; }
      if (sql === 'DELETE FROM animals WHERE id = ?') { deletedAnimal = true; return [{}]; }
      if (sql.startsWith('SELECT id FROM users')) return [[{ id: 2 }]];
      if (sql.startsWith('SELECT role')) return [targetRole === 'user' ? [] : [{ role: targetRole }]];
      if (sql.startsWith('INSERT INTO account_roles')) { targetRole = 'staff'; return [{}]; }
      if (sql.startsWith('DELETE FROM account_roles')) { targetRole = 'user'; return [{}]; }
      throw new Error('Unexpected transaction query');
    }
  });
  let uploaded;
  let server;
  let registered = false;
  let role = 'user';
  let edited = false;
  const createdAnimals = [];
  const animalOptions = [];
  db.query = async (sql, values) => {
    if (sql === 'SELECT id, kind, value, species FROM animal_options ORDER BY id') return [animalOptions];
    if (sql.startsWith('INSERT INTO animal_options')) {
      if (animalOptions.some(option => option.kind === values[0] && option.value === values[1] && option.species === values[2])) throw Object.assign(new Error('duplicate'), { code: 'ER_DUP_ENTRY' });
      const id = animalOptions.length + 1;
      animalOptions.push({ id, kind: values[0], value: values[1], species: values[2] });
      return [{ insertId: id }];
    }
    if (sql.startsWith('INSERT INTO animals (')) {
      createdAnimals.push(values);
      return [{ insertId: 100 + createdAnimals.length }];
    }
    if (sql === 'SELECT id, id_prefix, id_number, name, species, age, breed_type FROM animals') return [[{ id: 1, name: 'Test animal', id_prefix: 'DOG', id_number: 1 }, { id: 2, name: 'Another animal', id_prefix: 'CAT', id_number: 2 }]];
    if (sql === 'SELECT id, animal_id, mime_type FROM animal_media ORDER BY id') return [[{ id: 10, animal_id: 1, mime_type: 'image/png' }, { id: 11, animal_id: 1, mime_type: 'image/jpeg' }, { id: 12, animal_id: 2, mime_type: 'video/mp4' }]];
    if (sql.startsWith('INSERT INTO animal_media')) { uploaded = { filename: values[1], mime_type: values[2] }; return [{ insertId: 999999 }]; }
    if (sql.startsWith('SELECT filename')) return [uploaded ? [uploaded] : []];
    if (sql.startsWith('DELETE FROM animal_media')) return [{ affectedRows: 1 }];
    if (sql.startsWith('SELECT u.id, u.username, COALESCE')) return [[{ id: 1, username, role }]];
    if (sql === 'SELECT id FROM animals WHERE id = ?') return [[{ id: 1 }]];
    if (sql.startsWith('UPDATE animals SET')) { edited = true; return [{ affectedRows: 1 }]; }
    if (sql.includes('FROM animals ORDER BY id')) return [[{ id: 1, name: 'Test animal' }]];
    if (sql.startsWith('SELECT u.id, u.username, u.email')) return [[{ id: 1, username, email: 'test@example.com', role }]];
    if (sql === "SELECT id FROM users WHERE username = ? OR email = ?") return [registered ? [{ id: 2 }] : []];
    if (sql.startsWith("INSERT INTO users ")) {
      registered = true;
      return [{ insertId: 2 }];
    }
    assert.equal(sql, "SELECT * FROM users WHERE username = ?");
    return [values[0] === username ? [{ id: 1, username, salt, password_hash: passwordHash }] : []];
  };
  express.application.listen = function () {
    server = originalListen.call(this, 0, "127.0.0.1");
    return server;
  };

  try {
    await import("./index.js");
    if (!server.listening) await new Promise((resolve) => server.once("listening", resolve));
    const base = `http://127.0.0.1:${server.address().port}`;
    const request = (path, options = {}) => fetch(base + path, { redirect: "manual", ...options });
    const login = (enteredPassword, cookie) => request("/login", {
      method: "POST",
      headers: cookie ? { Cookie: cookie } : {},
      body: new URLSearchParams({ username, password: enteredPassword })
    });

    const anonymous = await request("/profile");
    const listing = await request('/api/animals');
    assert.equal(listing.status, 200);
    const listed = await listing.json();
    assert.deepEqual(listed[0].media.map(item => item.url), ['/api/media/10', '/api/media/11']);
    assert.deepEqual(listed[1].media.map(item => item.url), ['/api/media/12']);
    assert.ok(listed.every(animal => animal.media.every(item => !('filename' in item))));
    assert.equal(anonymous.status, 302);
    assert.equal(anonymous.headers.get("location"), "/login.html");
    assert.equal(anonymous.headers.get("set-cookie"), null);
    assert.equal((await login("wrong password")).status, 401);

    const loggedIn = await login(password);
    assert.equal(loggedIn.status, 200);
    assert.equal(loggedIn.headers.get("location"), null);
    const loginResult = await loggedIn.json();
    assert.equal(loginResult.message, `Welcome, ${username}!`);
    const cookieHeader = loggedIn.headers.get("set-cookie");
    assert.match(cookieHeader, /HttpOnly/i);
    assert.match(cookieHeader, /SameSite=Lax/i);
    assert.doesNotMatch(cookieHeader, /Expires=|Max-Age=/i);
    const firstCookie = cookieHeader.split(";")[0];
    const session = await request("/api/session", { headers: { Cookie: firstCookie, Origin: "http://localhost:5173" } });
    assert.equal(session.headers.get("access-control-allow-credentials"), "true");
    assert.deepEqual(await session.json(), { user: { id: 1, username, role: 'user' } });
    const profile = await request("/profile", { headers: { Cookie: firstCookie } });
    assert.equal(profile.status, 200);
    assert.equal(profile.headers.get("cache-control"), "no-store");
    const html = await profile.text();
    assert.match(html, /test &lt;script&gt;alert\(&quot;x&quot;\)&lt;\/script&gt;/);
    assert.doesNotMatch(html, /<script>/);
    assert.ok(html.includes('href="/logout"'));

    //logging in again rotates the session id
    const repeatedLogin = await login(password, firstCookie);
    const secondCookie = repeatedLogin.headers.get("set-cookie").split(";")[0];
    assert.notEqual(firstCookie, secondCookie);
    assert.equal((await request("/profile", { headers: { Cookie: firstCookie } })).status, 302);
    assert.equal((await request("/profile", { headers: { Cookie: secondCookie } })).status, 200);

    const pet = { name: 'Test animal', species: 'Dog', age: 2, breed_type: '', description: 'Friendly', ideal_home: '', care_needs: '' };
    //check staff option creation validation duplicates and public visibility
    const addOption = (cookie, data, extra = {}) => request('/api/animal-options', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Shelter-Request': '1', ...(cookie ? { Cookie: cookie } : {}), ...extra }, body: JSON.stringify(data) });
    const speciesOption = { kind: 'species', value: ' Rabbit ' };
    assert.equal((await addOption(null, speciesOption)).status, 401);
    assert.equal((await addOption(secondCookie, speciesOption)).status, 403);
    //check staff-only deletion without deleting real animal records
    const removeAnimal = (cookie, id = '1', extra = {}) => request('/api/animals/' + id, { method: 'DELETE', headers: { 'X-Shelter-Request': '1', ...(cookie ? { Cookie: cookie } : {}), ...extra } });
    assert.equal((await removeAnimal()).status, 401);
    assert.equal((await removeAnimal(secondCookie)).status, 403);
    //check creation permissions and validation without inserting real animals
    const create = (cookie, data = pet, extra = {}) => request('/api/animals', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Shelter-Request': '1', ...(cookie ? { Cookie: cookie } : {}), ...extra }, body: JSON.stringify(data) });
    assert.equal((await create()).status, 401);
    assert.equal((await create(secondCookie)).status, 403);
    assert.equal(createdAnimals.length, 0);
    const edit = (cookie, extra = {}) => request('/api/animals/1', { method: 'PUT', headers: { 'Content-Type': 'application/json', 'X-Shelter-Request': '1', ...(cookie ? { Cookie: cookie } : {}), ...extra }, body: JSON.stringify(pet) });
    assert.equal((await edit()).status, 401);
    assert.equal((await edit(secondCookie)).status, 403);
    assert.equal(edited, false);
    for (const path of ['/api/owner/users', '/api/owner/animals']) {
      assert.equal((await request(path)).status, 401);
      assert.equal((await request(path, { headers: { Cookie: secondCookie } })).status, 403);
    }
    const upload = () => request('/api/animals/1/media', { method: 'POST', headers: { Cookie: secondCookie, 'X-Shelter-Request': '1', 'Content-Type': 'image/png' }, body: 'not a real image' });
    assert.equal((await upload()).status, 403);
    role = 'staff';
    assert.equal((await addOption(secondCookie, speciesOption, { 'X-Shelter-Request': '' })).status, 403);
    assert.equal((await addOption(secondCookie, speciesOption)).status, 201);
    assert.equal((await addOption(secondCookie, { kind: 'species', value: 'RABBIT' })).status, 409);
    assert.equal((await addOption(secondCookie, { kind: 'breed_type', value: 'Lop', species: 'Rabbit' })).status, 201);
    assert.equal((await addOption(secondCookie, { kind: 'age', value: '0' })).status, 201);
    for (const option of [{ kind: 'species', value: ' ' }, { kind: 'breed_type', value: 'Lop' }, { kind: 'age', value: '-1' }, { kind: 'age', value: '1.5' }, { kind: 'age', value: '201' }, { kind: 'role', value: 'owner' }]) assert.equal((await addOption(secondCookie, option)).status, 400);
    const publicOptions = await request('/api/animal-options');
    assert.equal(publicOptions.status, 200);
    assert.deepEqual(await publicOptions.json(), [{ id: 1, kind: 'species', value: 'rabbit', species: '' }, { id: 2, kind: 'breed_type', value: 'lop', species: 'rabbit' }, { id: 3, kind: 'age', value: '0', species: '' }]);
    assert.equal((await removeAnimal(secondCookie, '1', { 'X-Shelter-Request': '' })).status, 403);
    assert.equal((await removeAnimal(secondCookie, 'invalid')).status, 400);
    assert.equal((await removeAnimal(secondCookie, '404')).status, 404);
    assert.equal(deletedAnimal, false);
    assert.equal((await removeAnimal(secondCookie)).status, 200);
    assert.equal(deletedAnimal, true);
    assert.equal(deletedAnimalMedia, true);
    assert.equal((await create(secondCookie, pet, { 'X-Shelter-Request': '' })).status, 403);
    for (const invalid of [{ ...pet, name: ' ' }, { ...pet, species: '' }, { ...pet, age: -1 }, { ...pet, age: 1.5 }, { ...pet, description: 'a'.repeat(15001) }, {}]) {
      assert.equal((await create(secondCookie, invalid)).status, 400);
    }
    assert.equal(createdAnimals.length, 0);
    const newPet = await create(secondCookie, { ...pet, name: ' New animal ', age: null, role: 'owner', id: 999 });
    assert.equal(newPet.status, 201);
    assert.deepEqual(await newPet.json(), { ...pet, name: 'New animal', age: null, id: 101, id_prefix: 'DOG', id_number: 3, media: [] });
    assert.deepEqual(createdAnimals[0], ['New animal', 'Dog', null, '', 'Friendly', '', '', 'DOG', 3]);
    //reject duplicate numbers and malformed identifiers before writing records
    assert.equal((await create(secondCookie, { ...pet, id_prefix: 'DOG', id_number: 99 })).status, 409);
    assert.equal((await create(secondCookie, { ...pet, id_prefix: 'D1G' })).status, 400);
    assert.equal((await create(secondCookie, { ...pet, id_number: 0 })).status, 400);
    const idEdit = await request('/api/animals/1', { method: 'PUT', headers: { Cookie: secondCookie, 'X-Shelter-Request': '1', 'Content-Type': 'application/json' }, body: JSON.stringify({ ...pet, id_prefix: 'PUP', id_number: 20 }) });
    assert.equal(idEdit.status, 200);
    const changedId = await idEdit.json();
    assert.equal(changedId.id, 1);
    assert.equal(changedId.id_prefix, 'PUP');
    assert.equal(changedId.id_number, 20);
    assert.equal((await edit(secondCookie)).status, 200);
    assert.equal(edited, true);
    assert.equal((await edit(secondCookie, { 'X-Shelter-Request': '' })).status, 403);
    assert.equal((await upload()).status, 400);
    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aYoQAAAAASUVORK5CYII=', 'base64');
    const mediaUpload = await request('/api/animals/1/media', { method: 'POST', headers: { Cookie: secondCookie, 'X-Shelter-Request': '1', 'Content-Type': 'image/png' }, body: png });
    assert.equal(mediaUpload.status, 201);
    const mediaResponse = await request('/api/media/999999');
    assert.equal(mediaResponse.status, 200);
    assert.match(mediaResponse.headers.get('content-type'), /image\/png/);
    assert.deepEqual(Buffer.from(await mediaResponse.arrayBuffer()), png);
    assert.equal((await request('/api/animals/1/media/999999', { method: 'DELETE', headers: { Cookie: secondCookie, 'X-Shelter-Request': '1' } })).status, 200);
    assert.equal((await request('/api/owner/users', { headers: { Cookie: secondCookie } })).status, 403);
    assert.equal((await request('/api/owner/users/2/role', { method: 'PUT', headers: { Cookie: secondCookie, 'X-Shelter-Request': '1', 'Content-Type': 'application/json' }, body: '{"role":"staff"}' })).status, 403);
    role = 'user';
    assert.equal((await create(secondCookie)).status, 403);
    assert.equal((await edit(secondCookie)).status, 403, 'revoking staff takes effect in the existing session');
    role = 'owner';
    assert.equal((await create(secondCookie, { ...pet, id_prefix: 'DOG', id_number: 25 })).status, 403);
    assert.equal((await addOption(secondCookie, { kind: 'species', value: 'Bird' })).status, 201);
    assert.equal((await addOption(secondCookie, { kind: 'breed_type', value: 'Parakeet', species: 'Bird' })).status, 201);
    assert.equal((await addOption(secondCookie, { kind: 'age', value: '3' })).status, 403);
    assert.equal((await removeAnimal(secondCookie)).status, 403);
    assert.equal((await create(secondCookie)).status, 201);
    assert.equal(createdAnimals.length, 2);
    assert.equal((await edit(secondCookie)).status, 200);
    for (const path of ['/api/owner/users', '/api/owner/animals']) assert.equal((await request(path, { headers: { Cookie: secondCookie } })).status, 200);
    assert.equal((await request('/api/owner/users/2/role', { method: 'PUT', headers: { Cookie: secondCookie, 'X-Shelter-Request': '1', 'Content-Type': 'application/json' }, body: '{"role":"owner"}' })).status, 400);
    const setRole = role => request('/api/owner/users/2/role', { method: 'PUT', headers: { Cookie: secondCookie, 'X-Shelter-Request': '1', 'Content-Type': 'application/json' }, body: JSON.stringify({ role }) });
    assert.equal((await setRole('staff')).status, 200);
    assert.equal(targetRole, 'staff');
    assert.equal((await setRole('user')).status, 200);
    assert.equal(targetRole, 'user');
    targetRole = 'owner';
    assert.equal((await setRole('user')).status, 403);

    const logout = await request("/logout", { headers: { Cookie: secondCookie } });
    assert.equal(logout.status, 302);
    assert.match(logout.headers.get("set-cookie"), /shelter\.sid=;/);
    assert.equal((await request("/profile", { headers: { Cookie: secondCookie } })).status, 302);
    assert.deepEqual(await (await request("/api/session", { headers: { Cookie: secondCookie } })).json(), { user: null });
    assert.equal((await request("/account.css")).status, 200);

    //simulate registration without writing a real database record
    const register = () => request("/register", {
      method: "POST",
      body: new URLSearchParams({ username: "new-user", email: "test@example.com", password })
    });
    const registration = await register();
    assert.equal(registration.status, 201);
    assert.equal(registration.headers.get("location"), null);
    assert.match((await registration.json()).message, /successfully registered/);
    const duplicate = await register();
    assert.equal(duplicate.status, 409);
    assert.equal((await duplicate.json()).error, "Username or email already exists.");
  } finally {
    db.query = originalQuery;
    db.getConnection = originalGetConnection;
    express.application.listen = originalListen;
    if (server) await new Promise((resolve) => server.close(resolve));
    await db.end();
  }
});
