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
- `GET /api/projects`, `POST /api/projects`, `GET /api/projects/:id`, and `PUT /api/projects/:id` are the owner-only API. Browser users sign in at `/login` over HTTPS. Nginx checks the owner session through an internal route; project endpoints and draft review also verify the same session in PHP. The password hash is provisioned outside the repository.
- Each project stores its own validated JSON snapshot in MariaDB. Saves use an atomic version check and reject stale writes (HTTP 409). This preserves the current prototype's behavior and is a first persistence step, not the fully normalized SDD schema. In particular, separate relational tables, multi-user ACLs, and full historical graph snapshots are not implemented here.

## Agent screening

The [Peta Testing MCP](server/MCP.md) lets a scoped agent read maps and submit additions for owner review. It cannot apply changes or record test outcomes on its own.

## Owner password

After signing in, the **Ganti password** link opens `/account/password`. The form verifies the current password and replaces only the `ahmad` website credential; it does not rotate the MCP bearer token. The new password is stored only as a bcrypt hash. Changing it invalidates every existing website session. Use **Keluar** on the account page to end the current session without rotating the password.

The website credential file is `/var/lib/peta-testing-auth/owner.htpasswd`, outside the web root. Sessions live in the dedicated FPM account's private `/var/lib/peta-testing-sessions` directory (mode `0700`) and expire after eight hours. The initial password file under the operator's home directory is bootstrap-only and does not track subsequent changes. Run `php scripts/owner-session.test.php` and `php scripts/password-store.test.php`; only exercise a successful rotation against an isolated fixture, not the live owner's credential.
