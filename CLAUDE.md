# Token Derby

## Versions and changelog belong to the release script — never edit them

`scripts/release.mjs` owns all three of these files. Never edit them as part of
feature work, for either component:

- `cli/package.json` — the `version` field
- `web/package.json` — the `version` field (the site's version)
- `web/projects/site/src/changelog.json` — the entry list (holds both `cli` and `site` entries)

Releases run through it, not by hand:

- `make publish-cli` → `release.mjs cli` — bumps the CLI version, records the
  changelog entry, publishes to npm
- `make deploy` → `release.mjs site` — same for the site, then deploys

The script prompts for the bump level and the changelog lines at release time, and
reverts both the version and the entry if the release step fails. Editing either
file by hand puts a version in the changelog that was never published, and leaves
the script reverting to a state that was already wrong.

Build the feature, update the relevant README, and stop there. This applies even
when a change is plainly user-facing and an entry would look correct — do not add
one preemptively.

## Site loading states use `td-loader` — never plain "Loading…" text

Any new site page that waits on data before it can render shows one
`<td-loader />` (from `@token-derby/ui`) while it loads. Don't use a
`<p>Loading…</p>`, a spinner of your own, a spinner inside a panel, or a blank area.

- Wait for all of the page's data, then swap the single central loader for the
  content or an error. It centres itself with `margin: auto` in the page's main
  flex column.
- Leave any API-sourced title (an org or race name) blank until the response
  arrives. Showing the typed URL value first makes it jump when the real casing
  lands.
- Don't add your own delay or fade. The loader hides itself for the first 250ms
  and respects `prefers-reduced-motion`.
- Add a test that the loader shows before the data resolves and is gone after,
  like `web/projects/site/src/app/race/race.page.spec.ts`.

## Missing resources use `td-not-found` — never a bare message

When a site page can't find what it was asked for (an unknown race, org, or any
other resource, or an unknown route), render `<td-not-found>` with a `title`,
a `message` and a `backLabel`, and handle its `back` output. Don't hand-write a
"not found" paragraph or a one-off error section.

- Pass the typed value as a `{ strong: value }` part of `message`. It's rendered
  as text, so don't escape it yourself and never build the message as HTML.
- Always handle `back` by routing in-app, the same way the header Home buttons do.
- Place it in the page's main flex column, the same way as the loader. It centres
  itself.
- Add a test that the not-found error renders it, like
  `web/projects/site/src/app/org/org.page.spec.ts`.
