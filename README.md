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

Serve only `dist/` from Nginx. This app uses one root page with shareable `?mode=impact` and `?mode=regression` URLs; it doesn't require a Node process in production. Test notes and runs remain in memory, just like the Lovable prototype, and reset when the page reloads.
