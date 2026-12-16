# Peta Testing MCP

- Client name: `peta-testing`
- URL: `https://feature.ahmadzaenimubarok.my.id/mcp`
- Transport: stateless Streamable HTTP, JSON replies. Use `Authorization: Bearer <token>` and `Accept: application/json, text/event-stream`. There is no session ID or persistent SSE connection; authenticated HTTP GET/DELETE receive 405. Native clients need no Origin; browser origins other than the site are rejected.
- Authentication: separate agent bearer, never the browser password. The owner can read the token via SSH at `~/.config/peta-testing/mcp-token`. Keep it in a client secret store or environment variable, not in a repo or prompt. The protected `/etc/peta-testing/mcp-access.json` stores the token's SHA-256 hash and the integer `project_ids` allowlist. Only an explicit `"all_projects": true` grants access to all current and future projects; absent or false uses the allowlist. Enable all-project access only at the owner's request. It does not bypass draft review or grant permission to record test results.

## Workflow

1. `list_projects` returns only projects authorized for the token.
2. `get_project_map(project_id)` returns the current version, map and `activeRunId`. Each active feature includes `status` and `reason` from its last recorded test result in the active run, matching the UI. No result in that run means `Belum diuji`; `reason` is the saved test note, or `null` if absent or blank. Results from other runs and impact predictions do not determine the status. This is read-only: it does not execute tests, record results, or return test history. For feature mapping, read the source repo locally, identify functional dependencies, and collect concise source references (for example, path and line, not raw internal source or credentials).
3. `submit_screening_draft(project_id, base_version, summary, pages, features, dependencies)` checks and queues the addition. Existing destinations use their existing ID; new records use short refs within the same draft. Each row requires `evidence`. Resending the same draft at the same version returns the previous draft ID. The tool never changes the live map.
4. The owner reviews at `https://feature.ahmadzaenimubarok.my.id/mcp/review` using the existing site login. Approval applies the batch and creates a graph revision in one transaction; rejection leaves the graph untouched. Drafts based on an older graph and duplicate rows are rejected rather than merged silently. A result-only or run-only save advances the snapshot `version` but does not invalidate a draft; changes to pages, features, or dependencies do. New features are untested; conditions on imported links are marked unconfirmed. Agent credentials cannot approve or reject.

## Deploy and verify

Apply `mcp.sql` as MariaDB admin, provision the scoped bearer configuration outside the web root, install the three `mcp*.php` files beside `projects.php`, and validate/reload Nginx with the updated vhost. Run `php scripts/mcp-core.test.php` for proposal validation. Verify `initialize`, `tools/list`, and scoped live reads with an actual MCP client. For approval and data-write tests, work only with an isolated fixture project, verify read-back, and remove the test rows. The PHP-FPM pool is shared with this project's browser API; no new long-running Node process is needed.
