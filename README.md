# Orbit

Every distributed team pays a hidden time-zone tax: work that waits all night for someone asleep. **Orbit** is a Forge app for Jira that measures that tax and helps you shrink it.

It is built for a Lagos ↔ San Francisco handoff, but the idea is any two-city team that shares a Jira project and almost never shares an hour.

[Install Orbit on Jira](https://developer.atlassian.com/console/install/1d37a9fa-98b6-4394-85aa-30a7a5f1e3e8?signature=AYABeKorBjQOu64rmM6YodRko7oAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucB0KM93ctF6TSS9MagSAY24AAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDCuHkub2BImx1f9%2FZgIBEIA7%2F1IMcHwG3aZexORR6hdOgZ055gQzq0zja9VfQFW5wau8FNFVD3fSFZ%2BC5XX8V%2BNb3G%2FoyWrFGaGyWJYAB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgFG5eejSDvSJ347EJxulhO9AAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMCZFxAsw2NmUt25q%2FAgEQgDt5IckWVqMeraUHC4F91avlu%2BQjk%2FR25thym1454xfSd4%2FOPntiDe8bBupbUio2RRsulA7ICJqoVU7HcAAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEAX5zqLG%2FdI%2BdLyC84%2BLGdWwAAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAxzhieviPd%2Bx1WS8zACARCAO64Riu5jaqxKis38wbD%2FVunWwwucdA3qOAijRNePvnirTQ7rWCprHZM30e0aXwdftj76O8LRBdLEPcUoAgAAAAAMAAAQAAAAAAAAAAAAAAAAAEug3is9zIiJrEotWXRkFcz%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADKB1ks8fe8FfqWOPRYLlorjYNOH%2BDQ134iDJXBudEdvxNiP%2Bd7r8il89DYApmNyb74LgY%2BrEZfXvPSirHnxF8XgQOs%3D&product=jira) · [Testing notes](TESTING-NOTES.md) · [Devpost write-up](DEVPOST.md)

## What it does

- **Tonight view (new).** The project page opens on **Tonight**:
  - **10-second handoff** — Finish, Unblock, Leave closed, Ask: one line each, with a Copy button.
  - **Handoff cost** — hours tickets waited on a sleeping city **since the start of last night** (for example *since 18:00 PT*), the same window Ghost Hours replays, plus anything still waiting now. It moves once a minute and each ticket stops counting when its city wakes. Dollars are a translation at the team's own editable rate; the basis line says exactly what is counted.
  - **One set of numbers.** Three measures, always labelled: *waited overnight* (Ghost Hours), *waited since 18:00 PT* (the cost, the 10-second card and the handoff note), and *blocked 16h, since 17:40 PT* (aged blockers, counted from now on every load). Rovo receives the same labelled fields.
  - **Ghost Hours** — a scrubbable replay of last night: every comment, status change and handoff while the incoming city slept, bars for the hours each ticket waited (red: waiting on the city that slept; amber: waiting on the other city), and a next move at 09:00. **Have Rovo write it** opens the Orbit agent, which writes the next move from the replay and saves it back; the page then labels it *Written by Rovo*.
  - **Handoff note** — drafted from the brief (every line cites an issue key), editable, posted as a Jira comment on up to five brief tickets, or drafted and posted by Rovo after you approve.
  - **Don't wake them** — each person's city, local time, and whether to ping now or hold until their start. Rovo is told never to suggest an urgent ping to someone off shift.
  - **Weekly handoff score** — this week's mean against last week, best and weakest day.
  - **Handoff log** — every posted note, newest first, with **Copy as Confluence page** (pastes as a heading and table; no Confluence permission needed).
- **Real-project tax.** On your own tickets (not only the demo), Orbit reads comment authors, status and assignee changes (changelog) and each person's Jira time zone, and works out when a ticket started waiting on the other city. If profiles hide time zones, tax stays at zero rather than guessing.
- **Time-zone tax.** Rebuilds when a ticket was waiting on the other city and counts only weekday, off-shift hours. Weekends and a city’s own overnight are not tax. A weekly receipt shows hours lost versus hours saved by answering questions overnight, plus near-misses (“Alex was online 80 min after the handoff”).
- **Awake and knows.** Routing is “who is on the waiting side **and** has knowledge,” not merely “anyone in that city.” Knowledge comes from assignees, commenters, component leads, and similar closed tickets.
- **Overnight answers.** Ask a question that would otherwise wait until the other morning. If the brief already has a locked decision or almost-done work that answers it, Orbit answers now, with issue keys as citations. If it cannot, the question is queued.
- **The brief.** Finish these, Do not reopen, Aged blockers, and First 15 minutes.
- **Handoff score.** Brief readiness, tax recovered, and next-shift validation. Until the incoming city accepts, the score is provisional. **Accept the baton** confirms the handover; **Flag handover** still takes the baton but records a flagged verdict.
- **Issue panel.** The same tax and brief placement on a single ticket.
- **Orbit in Rovo.** A Rovo agent that reads the same compiled brief via Forge actions — not a generic daily summary.

## Screenshots

From the Monday 12:18 WAT capture (San Francisco → Lagos handoff) used in the demo video:

| Tonight | Ghost Hours | Full brief |
| --- | --- | --- |
| ![Tonight](shots/v9/00-tonight-full.png) | ![Ghost Hours](shots/v9/01-ghost-hours-end.png) | ![Full brief](shots/v9/08-full-brief.png) |

Demo video (captioned, about 2½ minutes): [`video/final/orbit-demo-v3.mp4`](video/final/orbit-demo-v3.mp4).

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

Also try: “What happened while I slept?” (Ghost Hours, then saves a next move) and “Draft my handoff note” (drafts, asks before posting).

Actions: `get-latest-brief`, `get-almost-done`, `get-decisions`, `ask-overnight-question`, `get-overnight-answers`, `get-ghost-hours`, `save-next-move`, `draft-handoff`, `post-handoff`. `save-next-move` and `post-handoff` are CREATE actions, so Rovo asks for confirmation before running them. The agent is instructed to quote the brief’s `whoToAsk` / `routing.items` exactly.

## Seeded-demo disclosure

Please read the on-screen disclaimers on the cards themselves. In short:

- **Tax timelines are reconstructed.** Jira cannot backdate changelog entries, so demo tax history is stored as Orbit stamps on each ticket. The tax definition itself is honest: only weekday, off-shift, cross-zone wait.
- **Closed-ticket knowledge used for routing is seeded** for the same reason. Live comments and assignees on the open tickets also count.
- **The two-week handoff-score trend is seeded** so you can see the shape. Today’s bar updates when you accept or flag the baton.
- **Overnight questions** include a seeded set (three answered, one queued) so the receipt’s “hours saved” is visible on a first load. New questions you ask are real and stored in app storage.

Demo tickets carry labels such as `relay-demo` for compatibility. Do not treat the SUN project as a production backlog.

The figures in the video (63.7 h since 18:00 WAT, 60.4 h overnight, 23.8 h this week across 6 tickets, SUN-8 blocked 19h since 17:40 WAT, score 79 provisional) are from a Monday 12:18 WAT capture. At another time the clocks, wake times and hours will differ; the rules behind them do not.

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
shots/v9/            stills from the 12:18 WAT capture used in the video
video/orbit-demo-*.mp4
TESTING-NOTES.md      Judge / reviewer click-through
DEVPOST.md            Devpost submission text
VIDEO-SCRIPT.md       Narration script
LICENSE               MIT
```

## License

MIT. See [LICENSE](LICENSE).
