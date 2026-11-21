# Orbit

Every distributed team pays a hidden time-zone tax: work that waits all night for someone asleep. **Orbit** is a Forge app for Jira that measures that tax and helps you shrink it.

It is built for a Lagos ↔ San Francisco handoff, but the idea is any two-city team that shares a Jira project and almost never shares an hour.

[Install Orbit on Jira](https://developer.atlassian.com/console/install/1d37a9fa-98b6-4394-85aa-30a7a5f1e3e8?signature=AYABeKorBjQOu64rmM6YodRko7oAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucB0KM93ctF6TSS9MagSAY24AAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDCuHkub2BImx1f9%2FZgIBEIA7%2F1IMcHwG3aZexORR6hdOgZ055gQzq0zja9VfQFW5wau8FNFVD3fSFZ%2BC5XX8V%2BNb3G%2FoyWrFGaGyWJYAB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgFG5eejSDvSJ347EJxulhO9AAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMCZFxAsw2NmUt25q%2FAgEQgDt5IckWVqMeraUHC4F91avlu%2BQjk%2FR25thym1454xfSd4%2FOPntiDe8bBupbUio2RRsulA7ICJqoVU7HcAAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEAX5zqLG%2FdI%2BdLyC84%2BLGdWwAAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAxzhieviPd%2Bx1WS8zACARCAO64Riu5jaqxKis38wbD%2FVunWwwucdA3qOAijRNePvnirTQ7rWCprHZM30e0aXwdftj76O8LRBdLEPcUoAgAAAAAMAAAQAAAAAAAAAAAAAAAAAEug3is9zIiJrEotWXRkFcz%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADKB1ks8fe8FfqWOPRYLlorjYNOH%2BDQ134iDJXBudEdvxNiP%2Bd7r8il89DYApmNyb74LgY%2BrEZfXvPSirHnxF8XgQOs%3D&product=jira) · [Testing notes](TESTING-NOTES.md) · [Devpost write-up](DEVPOST.md)

## What it does

- **Time-zone tax.** Rebuilds when a ticket was waiting on the other city and counts only weekday, off-shift hours. Weekends and a city’s own overnight are not tax. A weekly receipt shows hours lost versus hours saved by answering questions overnight, plus near-misses (“Alex was online 80 min after the handoff”).
- **Awake and knows.** Routing is “who is on the waiting side **and** has knowledge,” not merely “anyone in that city.” Knowledge comes from assignees, commenters, component leads, and similar closed tickets.
- **Overnight answers.** Ask a question that would otherwise wait until the other morning. If the brief already has a locked decision or almost-done work that answers it, Orbit answers now, with issue keys as citations. If it cannot, the question is queued.
- **The brief.** Finish these, Do not reopen, Aged blockers, and First 15 minutes.
- **Handoff score.** Brief readiness, tax recovered, and next-shift validation. Until the incoming city accepts, the score is provisional. **Accept the baton** confirms the handover; **Flag handover** still takes the baton but records a flagged verdict.
- **Issue panel.** The same tax and brief placement on a single ticket.
- **Orbit in Rovo.** A Rovo agent that reads the same compiled brief via Forge actions — not a generic daily summary.

## Screenshots

From the 4K demo (Friday 14:00 PT / 23:00 WAT handoff story):

| Weekly receipt | Routing | Validated score |
| --- | --- | --- |
| ![Weekly receipt](video/stills/02-receipt.png) | ![Awake and knows](video/stills/04-routing.png) | ![Handoff score](video/stills/06-validated-score.png) |

Demo video (captioned, under five minutes): [`video/orbit-demo-v2-4k.mp4`](video/orbit-demo-v2-4k.mp4) and a 1080p share encode [`video/orbit-demo-v2-share.mp4`](video/orbit-demo-v2-share.mp4). Subtitles: [`video/orbit-demo.srt`](video/orbit-demo.srt).

## Install

You must be a site admin of the Jira site you install onto.

1. Open the [installation link](https://developer.atlassian.com/console/install/1d37a9fa-98b6-4394-85aa-30a7a5f1e3e8?signature=AYABeKorBjQOu64rmM6YodRko7oAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucB0KM93ctF6TSS9MagSAY24AAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDCuHkub2BImx1f9%2FZgIBEIA7%2F1IMcHwG3aZexORR6hdOgZ055gQzq0zja9VfQFW5wau8FNFVD3fSFZ%2BC5XX8V%2BNb3G%2FoyWrFGaGyWJYAB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgFG5eejSDvSJ347EJxulhO9AAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMCZFxAsw2NmUt25q%2FAgEQgDt5IckWVqMeraUHC4F91avlu%2BQjk%2FR25thym1454xfSd4%2FOPntiDe8bBupbUio2RRsulA7ICJqoVU7HcAAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEAX5zqLG%2FdI%2BdLyC84%2BLGdWwAAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAxzhieviPd%2Bx1WS8zACARCAO64Riu5jaqxKis38wbD%2FVunWwwucdA3qOAijRNePvnirTQ7rWCprHZM30e0aXwdftj76O8LRBdLEPcUoAgAAAAAMAAAQAAAAAAAAAAAAAAAAAEug3is9zIiJrEotWXRkFcz%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADKB1ks8fe8FfqWOPRYLlorjYNOH%2BDQ134iDJXBudEdvxNiP%2Bd7r8il89DYApmNyb74LgY%2BrEZfXvPSirHnxF8XgQOs%3D&product=jira).
2. Choose the Jira site, review the three scopes, and install:
   - `read:jira-work` — read issues, comments, and changelog used to compile the brief.
   - `write:jira-work` — used only to seed the Lagos–SF demo, stamp demo tax history, and write the baton-pass comment and property.
   - `storage:app` — store briefs, overnight questions, and the score trend.
3. There is no external egress. The production version is eligible for **Runs on Atlassian**.

After install, open a software project and the **Orbit** project page (a production install has no **Dev** badge). Click **Load Lagos–SF demo**, wait for the brief, then work top to bottom. Full click-through is in [TESTING-NOTES.md](TESTING-NOTES.md).

On the builder’s site, the production project page is:

`https://one-atlas-pyzu.atlassian.net/jira/software/projects/SUN/apps/1d37a9fa-98b6-4394-85aa-30a7a5f1e3e8/7abf4075-a49b-45c3-b970-932e497cc7c4`

(The URL uses the app id and the production environment id. An install-id URL 404s.)

## Rovo agent

The app registers a Rovo agent named **Orbit**. Prefer the production agent (no Dev badge). Ask it, with project key `SUN` if it asks:

- How much time-zone tax did we pay?
- Who can unblock SUN-8?
- Is the v2 API final?
- What was answered overnight?

Actions: `get-latest-brief`, `get-almost-done`, `get-decisions`, `ask-overnight-question`, `get-overnight-answers`. The agent is instructed to quote the brief’s `whoToAsk` / `routing.items` exactly.

## Seeded-demo disclosure

Please read the on-screen disclaimers on the cards themselves. In short:

- **Tax timelines are reconstructed.** Jira cannot backdate changelog entries, so demo tax history is stored as Orbit stamps on each ticket. The tax definition itself is honest: only weekday, off-shift, cross-zone wait.
- **Closed-ticket knowledge used for routing is seeded** for the same reason. Live comments and assignees on the open tickets also count.
- **The two-week handoff-score trend is seeded** so you can see the shape. Today’s bar updates when you accept or flag the baton.
- **Overnight questions** include a seeded set (three answered, one queued) so the receipt’s “hours saved” is visible on a first load. New questions you ask are real and stored in app storage.

Demo tickets carry labels such as `relay-demo` for compatibility. Do not treat the SUN project as a production backlog.

The Friday 14:00 PT / 23:00 WAT figures in the video (around 158 hours lost, 174 saved, Alex awake for SUN-8 and SUN-7, a provisional score around 90, 93 after Accept the baton) are from that injected-clock story. A live Saturday or a Lagos morning will show different clocks and wake times; the seeded tax and knowledge should stay in the same neighbourhood after a fresh demo load.

## How to run and deploy

This is a Forge app (runtime `nodejs24.x`, Custom UI on the project page and issue panel). You need the [Forge CLI](https://developer.atlassian.com/platform/forge/set-up-the-forge-cli/), Node 24, and a Forge API token. Do not commit the token.

```bash
cd app
npm install
npm run build:ui
npm test
```

Tests are Node’s built-in test runner (`node --test test/*.test.js`). Lint and deploy with the Forge CLI, using a token from the environment (never from the repo):

```bash
export FORGE_EMAIL='you@example.com'
export FORGE_API_TOKEN='…'   # from https://id.atlassian.com/manage-profile/security/api-tokens — do not commit this
npx forge lint
npx forge deploy --environment development
npx forge install --upgrade --environment development --site YOUR-SITE.atlassian.net --product jira
```

The app is already registered. Do not run `forge register` or invent an app ID. The id in `app/manifest.yml` is the registered Orbit app.

Default shifts are Lagos 09:00–18:00 WAT and San Francisco 09:00–18:00 PT. **Close my shift** recompiles the brief from live Jira plus demo stamps.

## Repository layout

```
app/                  Forge app (manifest, resolver, Rovo actions, tests, Custom UI)
logo/                 Orbit mark
video/stills/         4K stills from the demo
video/orbit-demo-*.mp4
TESTING-NOTES.md      Judge / reviewer click-through
DEVPOST.md            Devpost submission text
VIDEO-SCRIPT.md       Narration script
LICENSE               MIT
```

## License

MIT. See [LICENSE](LICENSE).
