<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `get_connector_setup_url` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Project rules

- UI-only prototype: all data lives in memory (`src/lib/peta/seed.ts` + reducer in `store.ts`); no backend yet. Why: the user asked for UI/UX only.
- Domain logic (impact traversal, priority, regression queue) stays pure in `src/lib/peta/impact.ts`, tested in `src/test/impact.test.ts`. Why: it maps to the SDD business rules and must be reusable when a backend is added.
- The graph canvas is custom (absolute nodes + SVG edges, own pan/zoom in `GraphCanvas.tsx`), not React Flow. Why: SSR-safe and fully styled by tokens.
- The mode (map/impact/regression) lives in the `mode` search param of `/`. Why: shareable URL state.
- Status is always shown as a text label via `src/components/peta/labels.tsx`, never color alone. Why: SDD accessibility rule.
