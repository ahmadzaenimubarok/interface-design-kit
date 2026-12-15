# Interface Design Kit

build ini untuk UI UX nya saja

This project was built with [Lovable](https://lovable.dev).

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/707d97cc-b923-4870-9368-44fa9fb2fa76).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Static React development

This standalone rewrite uses React, Vite and the original Tailwind styles instead of TanStack Start and Nitro. The `main` branch remains connected to Lovable; keep the static rewrite separate unless that integration is intentionally retired.

Use Node.js 22.12+ and Bun (the existing `bun.lock` pins dependencies):

```sh
bun install --frozen-lockfile
npm run dev
npm test
npm run build
npm run preview
```

Serve only `dist/` from Nginx. This app uses one root page with shareable `?mode=impact` and `?mode=regression` URLs. Node is used to build the frontend, not as a server process. Data is now loaded and saved through the same-origin PHP API in `server/projects.php`; serving only the static files without that API does not provide a working workspace.

## MariaDB workspace

- `server/projects.sql` creates the project catalog and a table-scoped MariaDB account. Run as a database administrator. The PHP-FPM pool runs under its dedicated OS account `peta_testing_app`; MariaDB authenticates that account over a local Unix socket. Do not publish the `server/` or `docs/` directories.
- `bun scripts/export-demo.ts | sudo mariadb` seeds **Dummy · Skor Turnamen** once without overwriting its state. Use **Tambah proyek** in the toolbar to start with an empty graph, and the **Proyek** selector to switch.
- `GET /api/projects`, `POST /api/projects`, `GET /api/projects/:id`, and `PUT /api/projects/:id` are the owner-only API. The production vhost uses HTTPS and Nginx Basic Auth for the whole app. The password hash is provisioned outside the repository.
- Each project stores its own validated JSON snapshot in MariaDB. Saves use an atomic version check and reject stale writes (HTTP 409). This preserves the current prototype's behavior and is a first persistence step, not the fully normalized SDD schema. In particular, separate relational tables, multi-user ACLs, and full historical graph snapshots are not implemented here.

## Agent screening

The [Peta Testing MCP](server/MCP.md) lets a scoped agent read maps and submit additions for owner review. It cannot apply changes or record test outcomes on its own.

## Owner password

After signing in, the **Ganti password** link opens `/account/password`. The form verifies the current password and replaces only the `ahmad` website credential; it does not rotate the MCP bearer token. The new password is stored only as a bcrypt hash. Browser Basic Auth can remember the old password until the next challenge; an incognito window can be used to sign in immediately with the new password.

The Nginx credential file is `/var/lib/peta-testing-auth/owner.htpasswd`, outside the web root. The directory is owned by the dedicated FPM account with group `www-data` and mode `2750`, so atomic file replacement preserves Nginx read access without allowing Nginx to write. The initial password file under the operator's home directory is bootstrap-only and does not track subsequent changes. Test the rotation logic with `php scripts/password-store.test.php` and only exercise a successful rotation against an isolated fixture, not the live owner's credential.
