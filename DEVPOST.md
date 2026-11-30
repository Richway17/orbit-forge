# Orbit

**Tagline:** Every distributed team pays a hidden time-zone tax: work that waits all night for someone asleep. Orbit measures that tax and shrinks it.

**Category:** Apps for Software Teams  
**Platform:** Atlassian Forge for Jira, with a Rovo agent  
**Install:** [Install Orbit on Jira](https://developer.atlassian.com/console/install/1d37a9fa-98b6-4394-85aa-30a7a5f1e3e8?signature=AYABeKorBjQOu64rmM6YodRko7oAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucB0KM93ctF6TSS9MagSAY24AAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDCuHkub2BImx1f9%2FZgIBEIA7%2F1IMcHwG3aZexORR6hdOgZ055gQzq0zja9VfQFW5wau8FNFVD3fSFZ%2BC5XX8V%2BNb3G%2FoyWrFGaGyWJYAB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgFG5eejSDvSJ347EJxulhO9AAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMCZFxAsw2NmUt25q%2FAgEQgDt5IckWVqMeraUHC4F91avlu%2BQjk%2FR25thym1454xfSd4%2FOPntiDe8bBupbUio2RRsulA7ICJqoVU7HcAAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEAX5zqLG%2FdI%2BdLyC84%2BLGdWwAAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAxzhieviPd%2Bx1WS8zACARCAO64Riu5jaqxKis38wbD%2FVunWwwucdA3qOAijRNePvnirTQ7rWCprHZM30e0aXwdftj76O8LRBdLEPcUoAgAAAAAMAAAQAAAAAAAAAAAAAAAAAEug3is9zIiJrEotWXRkFcz%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADKB1ks8fe8FfqWOPRYLlorjYNOH%2BDQ134iDJXBudEdvxNiP%2Bd7r8il89DYApmNyb74LgY%2BrEZfXvPSirHnxF8XgQOs%3D&product=jira)
**Source:** [https://github.com/Richway17/orbit-forge](https://github.com/Richway17/orbit-forge)  
**Demo video:** NEW_YOUTUBE_URL (upload `video/final/orbit-demo-v3.mp4`, unlisted or public; replaces https://youtu.be/KN7TAIi87aM)

---

## Inspiration

I build from Lagos and work with Web3 teams spread across time zones, often with almost no shared working hours. The failure is not that we missed a standup recap. It is that almost-finished work goes cold, a decision from yesterday gets reopened this morning, and a blocker ages quietly overnight — hours that nobody can point to, because Jira does not bill the time a ticket spent waiting for someone who was asleep in the other city.

A lot of tools in this space will summarise the day. I did not want another digest. I wanted a meter for that wait, and a brief that tells the incoming city what to finish, what not to reopen, who can actually unblock a ticket, and whether the handover held up.

## What it does

Orbit is a Jira project page (plus an issue panel) that compiles a follow-the-sun brief for a two-city team. Out of the box the cities are Lagos (09:00–18:00 WAT) and San Francisco (09:00–18:00 PT).

- **Tonight, in ten seconds.** The page opens on a 10-second handoff card (finish, unblock, leave closed, ask) beside the **handoff cost**: hours tickets waited on a sleeping city since the start of last night, moving once a minute while anything is still waiting, translated to dollars at the team's own editable rate. The card, the cost and the handoff note show the same figure; blocker ages say when the block started (*blocked 16h, since 17:40 PT*).
- **Ghost Hours.** A scrubbable replay of last night — every comment, status change and handoff while the incoming city slept, with bars for the hours each ticket waited — red on the city that slept, amber on the other. It ends at 09:00 with a next move. **Have Rovo write it** opens the Orbit agent, which reads the replay, writes the next move, and saves it back to the page, labelled *Written by Rovo*.
- **Rovo drafts and acts on handoffs.** Orbit drafts the handoff note from the brief, every line citing an issue key. You (or Rovo, after you approve) post it as a comment on up to five brief tickets. A **Don't wake them** guard shows who is off shift and when they start; Rovo never suggests an urgent ping to someone asleep.
- **Weekly handoff score and handoff log.** This week vs last week, and a log of every posted note with **Copy as Confluence page**.
- **Real Jira, not just the demo.** On your own tickets Orbit reads comment authors, changelog status and assignee changes, and each person's Jira time zone to work out when work started waiting on the other city.
- **Time-zone tax.** For each ticket, Orbit rebuilds when the work was waiting on the other city and counts only weekday, off-shift hours. Weekends and a city’s own overnight are not tax. The page shows a weekly receipt (hours lost vs hours saved by answering questions overnight), per-ticket bars, and either a live overlap countdown (“time left to move this ticket while Alex is still awake”) or a near-miss after the window closes.
- **Awake and knows.** Routing is not “anyone in that city.” A ticket waiting on San Francisco is offered only to people on that side, ranked by knowledge from assignees, commenters, component leads, and similar closed tickets. If no one awake has evidence, the brief says who to ask and when they wake.
- **Overnight answers.** Ask a question that would otherwise wait for the other morning. If the brief already contains a locked decision or almost-done work that answers it, Orbit answers now, with issue keys as citations, and credits the waiting hours saved. If it cannot, the question is queued for the other city’s morning.
- **Do not reopen, finish these, aged blockers, first 15 minutes.** The operational brief under the meters: almost-done work to finish rather than restart, locked decisions with the supporting quote, blockers that aged across a shift, and a short start plan.
- **Handoff score.** Three legs: brief readiness, tax recovered, and next-shift validation. Until the incoming city accepts, the score is provisional. **Accept the baton** marks the handover confirmed; **Flag handover** still takes the baton but records a flagged verdict.
- **Issue panel.** On a taxed ticket, the same tax and brief placement for that issue.
- **Orbit in Rovo.** A Rovo agent, also named Orbit, with actions that load the same compiled brief (tax, who to ask, locked decisions, overnight answers). It quotes issue keys from the brief. It does not invent a generic daily summary.

## How we built it

Orbit is a Forge app (runtime `nodejs24.x`) with a Custom UI project page and issue panel (React + Vite) and a Rovo agent declared in the manifest.

The brief is compiled in the Forge resolver from Jira issues and comments (`read:jira-work`), then stored in app KVS (`storage:app`) so the page and the Rovo actions read the same snapshot. Compiling happens when someone opens the page, clicks **Close my shift**, or loads the Lagos–SF demo; A stored brief is fresh for ten minutes (schema-versioned); after that the page shows it at once and refreshes in the background, and the Rovo actions read the same stored brief, so the page and the agent quote one snapshot. Blocker ages and the handoff cost are recomputed from the current time on every load. Who to ask is one waiting-side function used for the routing card, tax “unblocker” lines, and the Rovo payload, so the page and the agent cannot disagree.

Write scope (`write:jira-work`) is used only to seed the demo tickets and tax-history stamps, and to write the baton-pass comment and property when someone accepts or flags the handover. There is no external egress. The production version is eligible for **Runs on Atlassian**. The app asks for those three scopes and no others.

## Challenges we ran into

Jira cannot backdate changelog entries, so a realistic tax history for a seed demo cannot be inferred from “created yesterday.” Demo tax timelines are stored as Orbit stamps on each ticket, and every card that uses reconstructed history says so on the page.

Jira issue search also returns a truncated comment list. An early seed left a locked-decision comment still saying “Relay” on the ticket because the sync trusted the short search payload; the fix is to fetch the full comment thread before rewriting copy, and to brand quotes in memory when the brief is assembled.

A later production bug was sharper: after a hard refresh the page routed SUN-8 and SUN-7 to Alex, but a new Rovo chat still said “Ask Tolu.” The agent was not supposed to invent a name — it was reading a different suggestion than `routing.items` (stale action/cache and a second unblocker picker). Unifying every person suggestion on the waiting-side rule, and making the Rovo action return a freshly compiled brief, is what made the recaptured production chat match the page.

The figures in the demo video come from one Monday 12:18 WAT capture (San Francisco → Lagos handoff). Live installs use the real clock, so hours, wake times and countdowns move with the time you open the page, in either direction. The rule behind every figure is the same, and each card says what it counts.

## Accomplishments that we're proud of

A judge can install the app, open one project, load a Lagos–San Francisco demo, and see the tax, the receipt, the routing, overnight answers, and a provisional score without writing any handoff doc. The Rovo agent names the same people the page does, quotes the same blocker ages with their since-times, and asks before it writes anything. The demo video is a 2½-minute walkthrough of real Orbit renders and live Rovo captures, with every figure taken from one capture.

## What we learned

A brief that two surfaces share has to be one object. If the page and Rovo compute “who to ask” even slightly differently, or if one of them can serve a cached compile, a judge will catch it in a single question. I also learned to be literal about reconstructed demo history: hiding the seed makes a prettier screenshot and a worse submission. And “follow the sun” is only interesting if the product does something a digest cannot — count the wait, name the person who knows the work, and let the next city accept or flag the baton.

## What's next

Live tax should eventually come from real changelog and comment times on the judge’s own project, with the demo stamps remaining a seed, not the only path. The two-week score trend should fill from accepted handovers rather than a seeded shape. I would also like a quieter mid-week mode, so a team that is not in the middle of a Lagos close / San Francisco open still gets a truthful receipt whatever the time of day.

## Built with

- Atlassian Forge (Jira project page, issue panel, resolver, Rovo agent and actions)
- Forge Custom UI (React, Vite)
- Forge KVS (`storage:app`)
- Jira Cloud REST (issues, comments, issue properties)
- Rovo (Orbit agent; actions `get-latest-brief`, `get-almost-done`, `get-decisions`, `ask-overnight-question`, `get-overnight-answers`)

## Rovo bonus

Orbit ships a Rovo agent, named Orbit (key `orbit-agent`), that answers from the same brief the project page shows. The agent has nine actions, including Ghost Hours (it narrates last night and saves a next move back to the page) and handoff drafting and posting (it asks before writing to Jira). The original five: get the latest brief (tax, receipt, who to ask, finish these, do not reopen, aged blockers, overnight answers, score), get almost-done work, get locked decisions, ask an overnight question, and get overnight answers. Recommended probes: “How much time-zone tax did we pay?”, “Who can unblock SUN-8?”, “Is the v2 API final?”, “What was answered overnight?” Use project **SUN** if it asks for a key. Prefer the production agent (no **Dev** badge) on the builder’s site. The agent is instructed to quote `whoToAsk` / `routing.items` exactly and never to invent a teammate or call itself Relay.

## Testing notes (summary)

Full notes live in `TESTING-NOTES.md`. The short version:

1. Install from the link above as a site admin, or use the production install already on `one-atlas-pyzu.atlassian.net`. Open project **SUN** (“Lagos-SF Handoff”) and the **Orbit** project page (no Dev badge). The URL uses the app id and the production environment id; an install-id URL 404s.
2. Click **Load Lagos–SF demo**, wait for the brief, then work top to bottom: weekly receipt, time-zone tax, Awake and knows, overnight answers, handoff score, the four brief sections, the issue panel on a ticket such as SUN-8, and a new Orbit Rovo chat.
3. **Please read the on-screen disclaimers.** Tax timelines, closed-ticket routing knowledge, the two-week score trend, and a first-load set of overnight questions are seeded or reconstructed because Jira cannot backdate changelog. Live comments, new questions you ask, and baton accepts you click are real and stored in app storage. Demo tickets are labelled and are not a production backlog.
4. The figures in the video (63.7 h since 18:00 WAT, 60.4 h overnight, 23.8 h this week across 6 tickets, SUN-8 blocked 19h since 17:40 WAT, score 79 provisional) are from a Monday 12:18 WAT capture. At another time the clocks, wake times and hours will differ; the rules behind them do not.

## Install link

https://developer.atlassian.com/console/install/1d37a9fa-98b6-4394-85aa-30a7a5f1e3e8?signature=AYABeKorBjQOu64rmM6YodRko7oAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucB0KM93ctF6TSS9MagSAY24AAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDCuHkub2BImx1f9%2FZgIBEIA7%2F1IMcHwG3aZexORR6hdOgZ055gQzq0zja9VfQFW5wau8FNFVD3fSFZ%2BC5XX8V%2BNb3G%2FoyWrFGaGyWJYAB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgFG5eejSDvSJ347EJxulhO9AAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMCZFxAsw2NmUt25q%2FAgEQgDt5IckWVqMeraUHC4F91avlu%2BQjk%2FR25thym1454xfSd4%2FOPntiDe8bBupbUio2RRsulA7ICJqoVU7HcAAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEAX5zqLG%2FdI%2BdLyC84%2BLGdWwAAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAxzhieviPd%2Bx1WS8zACARCAO64Riu5jaqxKis38wbD%2FVunWwwucdA3qOAijRNePvnirTQ7rWCprHZM30e0aXwdftj76O8LRBdLEPcUoAgAAAAAMAAAQAAAAAAAAAAAAAAAAAEug3is9zIiJrEotWXRkFcz%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADKB1ks8fe8FfqWOPRYLlorjYNOH%2BDQ134iDJXBudEdvxNiP%2Bd7r8il89DYApmNyb74LgY%2BrEZfXvPSirHnxF8XgQOs%3D&product=jira

## Source code

The public repository is https://github.com/Richway17/orbit-forge.

---

## Go-live: Devpost fields to update (draft, not yet submitted)

| Devpost field | Change |
|---|---|
| Video demo link | Replace https://youtu.be/KN7TAIi87aM with the new upload of `video/final/orbit-demo-v3.mp4` |
| Elevator pitch / tagline | Keep: “Every distributed team pays a hidden time-zone tax: work that waits all night for someone asleep. Orbit measures that tax and shrinks it.” |
| About the project → How we built it | Paste the updated paragraph on the ten-minute shared brief (above) |
| About the project → Challenges | Paste the updated “figures in the demo video” paragraph (above) |
| About the project → Accomplishments | Paste the updated paragraph (above) |
| About the project → What's next | Paste the updated last sentence (above) |
| Testing instructions | Paste the updated step 4 (above) |
| Image gallery | Optional: replace with `shots/v9/00-tonight-full.png`, `01-ghost-hours-end.png`, `03-ten-second-card.png`, `08-full-brief.png` |
| Install link, repo link | No change |

