# AGENTS.md

Context for AI agents working in this repository.

## What this is

The public site for **[mcp.jmrp.io](https://mcp.jmrp.io)**: it lists the
self-hosted MCP servers and lets you try them from the browser. Astro + UnoCSS
with one Preact island, bilingual (English at the root, Spanish under `/es/`).

**This repo is NOT jmrp.io.** It serves a different domain, with its own
deployment and its own nginx configuration.

The MCP servers' infrastructure (the compose stack, egress through the VPSs,
updates) is documented separately, in `ops/mcp_server_info.md` — a gitignored
subtree of this repository, not a file under `/root`. Portainer is view-only
and is no longer in the deploy path.

## Constraints that cannot be broken

All five break something **silently**: nothing fails, and you find out late.

1. **Every artifact this repo deploys into `/etc/nginx/` carries the `_mcp`
   suffix.** jmrp.io deploys its own into the same snippets directory: a
   repeated name leaves the other site with the wrong CSP.

2. **HTML is never pre-compressed.** nginx injects the CSP nonce with
   `sub_filter`, which cannot rewrite a compressed file. Assets are
   pre-compressed; HTML is not. There is a test watching this.

3. **`/libgen*` and `/gitlab*` never go through the Cloudflare Worker.** They
   are a live proxy with SSE responses and healthchecks: a 24 h edge cache
   would freeze them. They are registered as zone routes with no worker.

4. **The inspector's GitLab token is never persisted.** Not `localStorage`,
   not `sessionStorage`, not the query string, not logs: it lives in component
   state and disappears on reload. There are e2e tests that check it.

5. **The vhost serves by allowlist.** A new file in `dist/` returns **404**
   until its `location` is added, and a generated snippet does nothing at all
   until the vhost `include`s it — `nginx -t` passes either way, because an
   unreferenced file in the snippets directory is not an error, it is simply
   never read. `scripts/deploy-live-mcp.mjs` warns about both and prints the
   exact line.

   **Editing the vhost and its snippets is part of the job, not something to
   hand off.** Do it, then `nginx -t`, then `systemctl reload nginx`, then
   verify against the live URL — a change that tests clean and was never
   reloaded is not done. Keep a copy of what you replaced so the reload can be
   undone. What must not change is the allowlist itself: it is the reason a
   stray file in `dist/` is not served, and widening it to a prefix to save a
   few lines gives that reason away.

## Things that have already bitten

- **The fonts need the `<Font>` component in the `<head>`, not just `fonts:`
  in `astro.config`.** `tokens.css` defines `--font-body` as
  `var(--font-ibm-plex-sans), …`; if that variable does not exist the whole
  declaration is invalid and the browser **ignores the entire fallback chain**.
  The site went to production in Times New Roman because of this.

- **`margin-inline: auto` on a flex-column child cancels the `stretch`.**
  `body` is `display: flex; flex-direction: column`, so the strips shrank to
  their content's width. They carry `width: 100%`.

- **In a row that switches to `flex-direction: column`, `flex-basis` stops
  being a width and becomes a height.** That is why the inspector had hundreds
  of pixels of dead space on mobile.

- **Form fields carry an absolute `font-size: 16px`, not `1rem`.** `base.css`
  applies `html { font-size: 90% }` below 900 px, so on mobile `1rem` is
  14.4 px — and below 16 px iOS Safari auto-zooms when the field is focused.
  The two search fields outside the inspector carry it only under
  `@media (any-pointer: coarse)`; with a mouse they stay at 14 px.

- **Cloudflare caches 404s.** A new file keeps returning 404 on the domain even
  once the origin serves it. The deployment script purges the cache.

- **`rewrite … break` ends the rewrite phase**, and with it any `if` that comes
  later in the same `location`. That is why the proxy snippet's `include` goes
  **before** the `rewrite` in the vhost.

## The inspector

Three tabs, one per thing an MCP server can offer: **tools**, **prompts** and
**resources**. Each one loads its catalog, lets you pick an entry and invokes
it (`tools/call`, `prompts/get`, `resources/read`).

Arguments are asked for with a **form generated from the schema**, not as raw
JSON. Raw JSON is the interface an LLM needs: it forces you to know the
property names, their types and which ones are required by heart.
`formFields()` resolves each property to a control — `enum` beats the type, so
an enumerated value is asked for with a dropdown — and `valuesToArgs()`
converts what was typed into the right JSON types.

Two decisions that look like details and are not:

- **Empty fields are omitted**, not sent empty. The servers validate strictly
  and an empty optional is rejected just like a malformed one.
- **JSON mode still exists** as an escape hatch: there are schemas with
  `oneOf`, `$ref` or composition that no form represents honestly.

Prompts declare their arguments as an array, not as a JSON Schema;
`promptSchema()` translates them so the form is generated by the same code and
there are not two generators to drift apart.

Everything that reaches the network goes through `useMcpCall`, which applies
the brake in `src/lib/rate-limit.ts`: a minimum gap between two calls to the
same method, a window cap, and a cooldown when the window is exceeded. It is
not a security control — the vhost is — but it keeps the inspector from being
a convenient way to hammer the origin.

## Styles

The styles are a **copy** of jmrp.io's: `src/styles/{tokens,base,global,
utilities}.css` and the UnoCSS configuration. If they change there, they have
to be synced across by hand — that is the price of keeping the repos separate.

**Do not reuse jmrp.io's navigation**: it links to root routes (`/about`,
`/blog`) that would 404 on this domain. Cross-site links are **absolute**
(`https://jmrp.io/…`).

## Where everything lives

| Path                                 | What it is                                                     |
| ------------------------------------ | -------------------------------------------------------------- |
| `src/data/servers.ts`                | The **single** source of truth for the MCP list                |
| `src/i18n/ui/`                       | EN/ES strings. Both branches must carry the same keys          |
| `src/components/Inspector.tsx`       | The island: tabs and state. Import nothing with `node:fs` here |
| `src/components/ArgsForm.tsx`        | The form generated from the schema                             |
| `src/components/inspector-parts.tsx` | Pieces that only render                                        |
| `src/components/Markdown.tsx`        | The laid-out view of a response, built from `src/lib/md.ts`    |
| `src/lib/mcp-catalog.ts`             | Reading `prompts/list` and `resources/list`                    |
| `src/lib/mcp-client.ts`              | POST + SSE parsing. No DOM, testable on its own                |
| `src/lib/rate-limit.ts`              | The inspector's request brake. Pure, no timers                 |
| `src/lib/identity.ts`                | The canonical `#person` node (see below)                       |
| `src/lib/seo.ts`                     | URLs, hreflang and metadata                                    |
| `scripts/run-verify.mjs`             | The QA pipeline (see Commands)                                 |
| `scripts/deploy-live-mcp.mjs`        | Deployment: snippets → nginx → CF purge                        |
| `src/integrations/post-build/`       | CSP, compression and minification                              |

## Identity (`#person`)

The canonical `Person` node is downloaded at build time from
`raw.githubusercontent.com/jmrplens/jmrp.io/main/public/identity/person.jsonld`,
with `identity/person.snapshot.json` as a fallback.

The download is **the same method the other documentation sites use**
(libgen-mcp, gitlab-mcp-server, phonometry…). Do not change it to read the file from the
local disk even though you build on the same machine as jmrp.io: GitHub
Actions' CI does not have that path, and the same commit would produce a build
with an identity in production and without one in CI.

Unlike those sites, the snapshot is **not versioned** here (git-ignored, the
author's decision of 2026-10-22): every build that downloads the document
rewrites it, so a change to the canonical entity needs no pull request in this
repository. `pnpm run identity:sync` writes it without building. A machine
that has never downloaded it has no fallback, and its build stops on a
network failure instead of publishing a page without an identity.

## Adding an MCP server

1. One entry in `src/data/servers.ts`.
2. In the vhost, an `upstream` and a `location ^~`, then `nginx -t` and a
   reload.
3. One line in the `SERVICES` array of `ops/scripts/mcp_update.sh`.

Neither the markup nor the DNS needs touching. And the CSP's `connect-src
'self'` still holds: **every MCP always hangs off `mcp.jmrp.io`**.

## Language

Everything in this repository is written in **English**: code comments,
configuration, commit messages, pull requests and replies to review bots. The
only Spanish is the site's own Spanish content — the `es` half of
`src/i18n/ui/`, the Spanish copy in `src/data/servers.ts`, and the one
deliberate Spanish line on the 404 page.

`pnpm spell` enforces it: the Spanish dictionary is switched on only for those
files, so a Spanish word anywhere else is reported as a misspelling.

## Commands

```bash
pnpm dev                  # development
pnpm build                # build AND deploy (swaps the symlink, publishes)
pnpm verify               # the full QA pipeline — run this before a PR
pnpm lint                 # eslint
pnpm lint:css             # stylelint
pnpm lint:md              # markdownlint
pnpm spell                # cspell
pnpm typecheck            # astro check
pnpm test:unit            # node:test
pnpm validate:html        # html-validate over dist/
pnpm test:e2e --workers=1 # playwright (calls the real endpoints)
pnpm identity:sync        # writes the local #person snapshot
```

`pnpm verify` is the gate, and it is what to run before calling anything
finished: static analysis first, then a build into the inactive colour
**without swapping it in**, then the checks that read that build, then Sonar,
then the e2e suite. It reports every failure across every phase in one run
instead of stopping at the first.

Note that `pnpm build` **deploys**: it retargets the `dist` symlink and runs
`deploy-live-mcp.mjs`, which touches nginx and purges Cloudflare. Use
`pnpm verify` to check your work.
