# Token Derby

A pixel-art daily horse race where each horse is a participant and every length gained is an output token their Claude Code produced. One-shot races, scheduled start/end times, customizable horses, terminal-as-life-support (close the terminal → your horse crashes).

- **Site:** https://app.tokenderby.co.uk
- **API:** https://api.tokenderby.co.uk
- **Admin:** https://admin.tokenderby.co.uk

## Project layout

- `shared/` — domain types, API contracts, error codes, constants
- `api/` — Lambda handlers (`createRace`, `getRace`, `joinRace`, `heartbeat`, `endRace`)
- `infra/` — AWS CDK stack (eu-west-2, with cross-region ACM in us-east-1)
- `cli/` — [`@mauricode/token-derby`](https://www.npmjs.com/package/@mauricode/token-derby) npm package — see `cli/README.md`
- `site/` — static race viewer — see `site/README.md`. Live at [app.tokenderby.co.uk](https://app.tokenderby.co.uk).

## Install the CLI

```bash
npm i -g @mauricode/token-derby@latest
token-derby --help
```

## Local development

```bash
# 1. Install
npm install

# 2. Start DynamoDB Local
make dynamodb-up

# 3. Run tests
npm test

# 4. Stop DynamoDB Local
make dynamodb-down
```

## Deploy

Requires AWS credentials for an account where `tokenderby.co.uk` and `mauricode.co.uk` are hosted in Route 53.

| Host | Serves |
| --- | --- |
| `app.tokenderby.co.uk` | the site, plus `/api/auth/*` so the Google sign-in state cookie lives on the site's origin |
| `api.tokenderby.co.uk` | the API, with no `/api` prefix (a CloudFront function adds it before the gateway) |
| `admin.tokenderby.co.uk` | the admin dashboard, which calls `api.` directly |
| `tokenderby.co.uk`, `www.` | 301 to `app.` |
| `token-derby.mauricode.co.uk` | 301 to `app.`, except `/api/*`, which still proxies the API for older CLIs |
| `admin.token-derby.mauricode.co.uk` | 301 to `admin.` |

```bash
cd infra
npx cdk bootstrap aws://<account>/eu-west-2
npx cdk bootstrap aws://<account>/us-east-1
npx cdk deploy
```

## Achievements

One registry entry per achievement lives in `shared/src/achievements/registry.ts`.
Checks run in `api/src/achievements/`: `race-checks.ts` on race finish,
`league-checks.ts` on league rollover, `hat-checks.ts` for hats. Badge art is in
`web/projects/ui/src/lib/achievement-badge/scenes.ts`. The signed-in jockey reads
theirs from `GET /api/jockey/me/achievements`.

To add one: add the registry entry, add its check, and add a scene. A missing
race-finish check fails `tsc` (`RACE_CHECKS` is a `Record` over every race-finish
id); league and hat checks aren't typed that way, so test them. A missing scene
fails the badge spec (`achievement-badge.spec.ts`).

Secret ids and scene keys are opaque (`secret-1` to `secret-6`). Their names and
descriptions live only in `api/src/achievements/secrets.ts` and are served once
earned; `api/test/achievements/secret-leak.test.ts` fails if any of that text
appears under `web/projects` or `shared/src`.

A race counts for achievements only if it is an org race with 3+ distinct
jockeys that ran long enough to earn full XP.

### Rollout

`ACHIEVEMENTS_LIVE` (Lambda env in `infra/lib/token-derby-stack.ts`, `'0'` by
default) gates all live recording.

1. Deploy with the flag off.
2. Dry run the backfill: `AWS_PROFILE=personal AWS_REGION=eu-west-2 npx tsx api/scripts/backfill-achievements.ts`
3. Apply it: the same command with `--apply`.
4. Set `ACHIEVEMENTS_LIVE=1` and deploy.

Run steps 3 and 4 in a window where no race ends and no league season rolls over
until the flag-on deploy has finished. Anything finalised between the backfill
and the flag going on is recorded by neither: the backfill has already scanned,
and the live path is still off.

The backfill grants every achievement marked `backfill` except the in-race
section, which needs live heartbeat history and starts at launch. It deletes
every achievement first, replays valid races in finish order (league races with
their division order), then each finished league season's rollover, then hats
from the current stable. That rebuilds the stats behind the live progress bars,
and it pays no XP. It exits non-zero and lists each failed race, season or hat
rebuild with its user; re-run it (before the flag is on) to repair them.

Don't re-run it once the flag is on. It deletes everything first, including all
the non-family achievements earned live since launch, which it never rebuilds. It
also replays only what its scan saw, so live recording during the run collides
with it: grants from a race finalised mid-run can be wiped or counted against
half-rebuilt stats, and a family step it has deleted but not yet rebuilt can be
granted again live, paying its XP twice. Hat grants are also re-dated to the run
time.

`org_ids` in `backfillAchievements` is for tests only: it wipes all achievements
of every user found in those orgs, but replays only those orgs' races,
so their achievements from anywhere else are lost.

### Trophy room

Winning a league race, a division race or a season title earns a trophy. Your
Paddock shows the newest five and links to `/paddock/trophies`, where every trophy
sits on a shelf (titles, race wins, division wins); hover or tap one for its
details. The signed-in jockey reads them from `GET /api/jockey/me/trophies`.

### Trophies backfill

Grants a trophy for every past league race (overall and division wins) and season
title. Put-if-absent, so it is safe to re-run and to run alongside live recording.
Dry run first and compare with the expected totals; pass `--apply` to write.
Re-running the backfill repairs any live grants that failed.

```
AWS_PROFILE=personal AWS_REGION=eu-west-2 npx tsx api/scripts/backfill-trophies.ts --dry-run
AWS_PROFILE=personal AWS_REGION=eu-west-2 npx tsx api/scripts/backfill-trophies.ts --apply
```

## Releases

`make deploy` releases the site, `make publish-cli` releases the CLI. Both bump
the version, prepend a `site/src/changelog.json` entry, publish, then announce
the release to every org that has "Release published" enabled in its Slackbot
settings. `make deploy` also accepts a `none` bump, which deploys the site as-is
with no version change, no changelog entry, and no announcement. `make
publish-cli` rejects `none` — npm won't accept a duplicate version.

The announcement needs these in the root `.env` (gitignored):

```
ADMIN_USERNAME=...
ADMIN_PASSWORD=...
TOKEN_DERBY_API_BASE=https://api.tokenderby.co.uk   # optional, this is the default
```

If the announcement fails after a successful publish, the release still
succeeds — retry with `make announce-release COMPONENT=cli VERSION=2.13.0`.

## Admin dashboard

The admin dashboard at `admin.tokenderby.co.uk` reads its single
owner credential from SSM SecureString parameters (never committed). Provision
them once per AWS account:

```bash
# 1. Hash your chosen password locally (prints "saltHex:hashHex"):
npx tsx -e "import('./api/src/lib/admin-auth.js').then(m => console.log(m.hashPassword(process.argv[1])))" 'YOUR_PASSWORD'

# 2. Store the three parameters as SecureStrings.
#    IMPORTANT: use the same account/region the stack deploys into — region
#    eu-west-2 (hardcoded in infra/bin/token-derby.ts), and the same profile you
#    deploy with (the Makefile uses --profile personal). The Lambdas read SSM in
#    their own region (eu-west-2); params written elsewhere → login 500s.
aws ssm put-parameter --profile personal --region eu-west-2 --type SecureString --name /token-derby/admin/username       --value 'omar'
aws ssm put-parameter --profile personal --region eu-west-2 --type SecureString --name /token-derby/admin/password-hash  --value 'SALT:HASH_FROM_STEP_1'
aws ssm put-parameter --profile personal --region eu-west-2 --type SecureString --name /token-derby/admin/session-secret --value "$(openssl rand -hex 32)"
```

The three admin Lambdas read these at cold start (cached). To rotate a value,
overwrite the parameter; the change takes effect on the next Lambda cold start.

The Lambdas are granted `ssm:GetParameter`, which is sufficient for `SecureString`
parameters encrypted with the default `aws/ssm` managed key (as created above). If
you instead encrypt them with a customer-managed KMS key, also grant the Lambdas
`kms:Decrypt` on that key.

## Google SSO

Web sign-in uses a Google OAuth client. Three SSM SecureStrings hold its
config, read at Lambda cold start and cached:

    /token-derby/auth/google-client-id
    /token-derby/auth/google-client-secret
    /token-derby/auth/state-secret          # openssl rand -hex 32

Provision them in the same account and region the stack deploys into
(`eu-west-2` — the CLI default is `eu-west-1`, and params in the wrong region
make sign-in 500 with no obvious cause):

```bash
aws ssm put-parameter --profile personal --region eu-west-2 --type SecureString \
  --name /token-derby/auth/google-client-id     --value 'YOUR_CLIENT_ID'
aws ssm put-parameter --profile personal --region eu-west-2 --type SecureString \
  --name /token-derby/auth/google-client-secret --value 'YOUR_CLIENT_SECRET'
aws ssm put-parameter --profile personal --region eu-west-2 --type SecureString \
  --name /token-derby/auth/state-secret         --value "$(openssl rand -hex 32)"
```

The Google client is a **Web application** client with two authorised redirect
URIs — the production callback, `https://app.tokenderby.co.uk/api/auth/google/callback`,
and `http://localhost:3000/api/auth/google/callback`
for the local harness. Authorised JavaScript origins stay empty: this is the
server-side code flow, not the browser SDK.

`tokenderby.co.uk` must be a verified domain in Google Search Console (DNS TXT at
the apex) before the consent screen will accept it. That record is **deliberately
not managed by CDK** — it covers the whole domain, and a `cdk destroy` would take
it with it, un-verifying the OAuth app.

To rotate the client secret: reset it in the Google console, then re-run the
`google-client-secret` command above. It takes effect on the next Lambda cold
start; no redeploy is needed.

## API (base: `https://api.tokenderby.co.uk`)

```
POST   /races                                              -> create a race
GET    /races/{join_code}                                  -> race view (polled by site / CLI)
POST   /races/{join_code}/join                             -> register a horse
POST   /races/{join_code}/horses/{horse_id}/heartbeat      -> update current_tokens
DELETE /races/admin/{admin_code}                           -> end the race
GET    /api/jockey/me/achievements                         -> the signed-in jockey's achievements
```

Request/response shapes and error envelopes are defined in `shared/src/api.ts` and `shared/src/errors.ts`.
