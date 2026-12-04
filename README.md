# Animal Shelter

Public animal IDs default to the first three letters of the species and a number, such as DOG-0004. Short species names are padded with X. Staff can override both parts in the profile editor. Numbers are unique across all animals and automatic numbering continues above the highest allocated number, including manual overrides. Deleted numbers are not reused automatically. Internal database keys and profile URLs stay unchanged when a public ID is edited.

Run npm install once, then npm run dev (or npm start) to start the website and backend together. On Windows PowerShell, use npm.cmd if script execution is disabled.

Open http://localhost:5173. The launcher checks MySQL using the existing .env settings (DB_HOST, DB_USER, DB_PASSWORD, DB_NAME, and optional DB_PORT) before starting the API and website. The configured database must be reachable and contain the shelter's existing tables. No separate backend command is needed. Press Ctrl+C to stop both services.

The website proxies API, login, registration, logout, and profile requests to the local backend on port 3001. Keep that port and the website's port available. Frontend changes reload automatically; restart after backend changes.

Run npm run build, then npm run preview to check the built website at http://localhost:4173 with the backend connected. This is a local preview, not a production hosting setup.

Run npm test to verify registration, login, sessions, and logout with an in-memory account, without creating database users.

Owner access is at /owner-access after logging in as the designated owner. Owners can edit all pet fields and media and grant or revoke staff access for existing accounts. Staff can edit pet profiles and upload/remove media; visitors and regular accounts remain read-only. Permissions are checked from the database on every protected request, so revocation takes effect immediately. New registrations never receive elevated privileges.

Startup creates the account_roles and animal_media tables if needed without changing existing pet records. Uploaded JPEG, PNG, WebP, MP4 and WebM files (up to 25 MB each) are stored in storage/media and served publicly through the API. Back up this directory together with the database. This local setup uses in-memory login sessions, so restarting requires logging in again.
