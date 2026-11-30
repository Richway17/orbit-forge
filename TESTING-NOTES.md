# Orbit — testing notes for judges

Orbit is a Forge app for Jira. It measures the hidden time-zone tax on distributed work — hours a ticket waited for someone asleep in the other city — and helps shrink it.

The app is registered and shown in the developer console as **Orbit**. Everything a user sees in Jira, including the Rovo agent, is named **Orbit**.

Production on the builder’s site is already installed and **Up-to-date** at major version **2** (2.4.0 as of 21 Nov 2026). Open Jira on **one-atlas-pyzu.atlassian.net**, project **SUN** (“Lagos-SF Handoff”).

The production Orbit project page is:

https://one-atlas-pyzu.atlassian.net/jira/software/projects/SUN/apps/1d37a9fa-98b6-4394-85aa-30a7a5f1e3e8/7abf4075-a49b-45c3-b970-932e497cc7c4

(The URL uses the app id and the production environment id. An install-id URL 404s.) The development install of the same app, on the same project, is the Orbit tab with the **Dev** badge, or:

https://one-atlas-pyzu.atlassian.net/jira/software/projects/SUN/apps/1d37a9fa-98b6-4394-85aa-30a7a5f1e3e8/15ad8e62-8c72-450c-8e8f-01c9949ecf36

---

## 1. How to install this app

You must be a site admin of the Jira site you install onto.

### If you have an installation link

The builder still has to turn on **Sharing** in the Atlassian developer console and copy the installation link (see “Remaining console steps” below). That step cannot be done from the Forge CLI. Once you have the link:

1. Open the installation link while logged in as a site admin.
2. Choose the Jira site to install onto.
3. Review the three scopes Orbit asks for, then install:
   - `read:jira-work` — read issues, comments, and changelog used to compile the brief.
   - `write:jira-work` — used only to seed the Lagos–SF demo, stamp demo tax history on those tickets, write the baton-pass comment and property when someone accepts or flags the handover, and post a handoff note you (or Rovo, after you confirm) choose to post.
   - `storage:app` — store briefs, overnight questions, and the score trend in app storage.
4. There is no external egress. The production version is eligible for **Runs on Atlassian**.

After install, a production Orbit has no “Dev” badge. (A “Dev” badge appears only on the development-environment install.)

### If you are testing on the builder’s site

You do not need a new install. Use the production installation already on **one-atlas-pyzu.atlassian.net**. Open the production Orbit project page (no Dev badge):

https://one-atlas-pyzu.atlassian.net/jira/software/projects/SUN/apps/1d37a9fa-98b6-4394-85aa-30a7a5f1e3e8/7abf4075-a49b-45c3-b970-932e497cc7c4

### Remaining console steps for the public install link

Sharing is already on and the judge install link is live. If you ever need to re-check distribution (do not generate a new link unless you intend to invalidate the current one):

1. Open the app in the developer console: [Orbit, distribution](https://developer.atlassian.com/console/myapps/1d37a9fa-98b6-4394-85aa-30a7a5f1e3e8/manage/distribution).
2. Under **Distribution controls**, choose **Edit**.
3. Set distribution to **Sharing** (not “Sharing within organization” — judges will not be in the builder’s org). Fill in the required app details and save.
4. Select **Jira** as the Atlassian app to install onto.
5. Copy the installation link and include it in the Codegeist submission. Generating a new link invalidates a previous one.

Official guide: [Distribute your apps](https://developer.atlassian.com/platform/forge/distribute-your-apps/).

---

## 2. Load the Lagos–San Francisco demo

1. In Jira, open the **Lagos-SF Handoff** project (key **SUN**).
2. Open the production **Orbit** project page (no Dev badge), either from project navigation / Apps → Orbit, or directly:
   https://one-atlas-pyzu.atlassian.net/jira/software/projects/SUN/apps/1d37a9fa-98b6-4394-85aa-30a7a5f1e3e8/7abf4075-a49b-45c3-b970-932e497cc7c4
3. Click **Load Lagos–SF demo**. The first run creates the demo tickets, comments, labels, and tax-history stamps, then compiles a brief. Later clicks reuse the same tickets and refresh the brief.
4. Wait until the brief appears. If a timeout warning appears, wait a few seconds and refresh — the tickets may already exist.

Default shifts are **Lagos 09:00–18:00 WAT** (`Africa/Lagos`) and **San Francisco 09:00–18:00 PT** (`America/Los_Angeles`). In November, that is 08:00–17:00 UTC and 17:00–02:00 UTC.

The brief uses the **live clock**. Overlap countdown copy, who is outgoing/incoming, and whether the score is still provisional will change with the current weekday and time. The demo video and screenshots come from a Monday 12:18 WAT capture (San Francisco → Lagos). At another time the clocks, wake times and countdowns will look different; the seeded tax, overnight answers and routing knowledge stay the same.

---

## 2a. Tonight view (Ghost Hours, cost, handoff note)

The page opens on **Tonight**.

1. **10-second handoff** (top left) — one line each for Finish, Unblock, Leave closed and Ask. **Copy** puts it on the clipboard.
2. **Handoff cost** (top right) — hours tickets waited on a sleeping city since the start of last night (*since 18:00 PT*), split into *overnight (Ghost Hours)* and *since 09:00 PT*. When a ticket is still waiting on a city that is off shift, the **Live** dot shows and the hours move once a minute until that city wakes. The 10-second card and the handoff note's last line show the same figure. Click the **$/h** rate to change your team's blended rate; the dollar line is a translation, the hours are the measurement.
3. **Ghost Hours** — drag the slider or click **Replay the night**. The clock shows both cities. Bars are hours a ticket waited while the city it needed was asleep — red for the city that slept, amber for the other city (hover a bar for its hours); dots are comments and status changes. At 09:00 the **next move** appears. Click **Have Rovo write it**: the Orbit agent opens in Rovo, reads the replay (`get-ghost-hours`), writes a next move, and saves it (`save-next-move`, which Rovo asks you to confirm). Refresh the page: the card now says *Written by Rovo*.
4. **Handoff note** (expand) — the **Don't wake them** row shows each person's local time and whether to ping or hold. Edit the draft and click **Post to N tickets** to add it as a Jira comment on those brief tickets, or click **Draft with Rovo** and approve the post in chat.
5. **Weekly handoff score** and **Handoff log** (expand) — the log lists each posted note; **Copy as Confluence page** pastes as a heading and table into any Confluence page.

Aged blockers read *Blocked 16h* with *since 17:40 PT* underneath. Ghost Hours counts only from 18:00, so its bar for the same ticket can be slightly shorter; both are labelled. On an empty board, Tonight shows one *Quiet night* panel with **Load Lagos–SF demo** and nothing else.

The Rovo agent is named **Orbit** (agent key `orbit-agent`). An older dev install that still lists an agent called *Relay* is showing a stale record from the previous key; reload Rovo and pick Orbit.

On the demo, Ghost Hours re-stages the eight demo tickets against **last night's** real window each time the brief compiles, so it always reads as last night (labelled “Demo night reconstructed”). Demo tax stamps are refreshed once per Lagos day. On a real project, Ghost Hours and the cost come from your Jira comments, changelog and people's time zones; nothing is staged.

Confluence: Orbit does not write to Confluence directly. That would need Confluence scopes and a Confluence install, which every Jira-only judge would have to approve. The log's Confluence copy needs no permission.

---

## 3. What to click

These are on the **Full brief** tab. Work top to bottom.

1. **Weekly receipt** — hours lost this week versus hours saved by answering questions overnight, plus the top near-misses (“Alex was online 80 min after the handoff”).
2. **Time-zone tax** — total hours tickets waited for the other city while that city was off-shift (weekdays only; weekends and a city’s own overnight are not tax). Expand **Show all** if more than three tickets are listed. Watch the overlap line: either a live countdown (“…left to move SUN-8 while Alex is still awake”) or a near-miss after the window closes.
3. **Awake and knows** — routing is “who is on shift **and** has knowledge,” not merely “waiting on this city.” Knowledge comes from assignees, commenters, component leads, and similar closed tickets. People without evidence fall through to “ask them when they wake.”
4. **Overnight answers** — questions answered from the brief corpus, with issue-key citations, and any question still queued for the other city’s morning. Type a question and click **Ask Orbit**. Try:
   - “Is the v2 API final?” — should cite the locked decision on SUN-5.
   - Something with no evidence on the brief — should queue for the sleeping city.
5. **Handoff score** — readiness, tax recovered, and next-shift validation. Before anyone on the incoming shift accepts, the score is **provisional** (the validation leg is omitted and the other two legs are scaled). Click **Accept the baton** to mark the handover confirmed; the score becomes **Validated by San Francisco** (or Lagos, depending on who is incoming). **Flag handover** still accepts the baton but records a flagged verdict and a lower validation score.
6. **Finish these / Do not reopen / Aged blockers / First 15 minutes** — the operational brief under the meters.
7. **Issue panel** — open a taxed ticket such as SUN-8. The Orbit issue panel shows that ticket’s tax and its place on the brief.
8. **Orbit in Rovo** — start a chat with the **Orbit** agent. On the builder’s site there may be two Orbit agents (development and production installs). Prefer the production agent, which has no **Dev** badge; both should show the green Orbit mark. Useful starters: “How much time-zone tax did we pay?”, “Is the v2 API final?”, “What was answered overnight?” Name project **SUN** if asked. The agent reads the same brief via Forge actions; it does not invent a generic daily summary.

**Close my shift** recompiles the brief from live Jira plus demo stamps. Use it after you add a comment or if the page looks stale.

---

## 4. Disclosures about seeded and reconstructed history

Please read the on-screen disclaimers on the cards themselves. In short:

- **Tax timelines are reconstructed.** Jira cannot backdate changelog entries, so demo tax history is stored as Orbit stamps on each ticket (`orbit-tax-history`). The tax definition itself is honest: only weekday, off-shift, cross-zone wait.
- **Closed-ticket knowledge used for routing is seeded** for the same reason (SUN-12 through SUN-21 and related demo work). Live comments and assignees on the open tickets also count.
- **The two-week handoff-score trend is seeded** so you can see the shape of “handoffs improving.” Today’s bar updates when you accept or flag the baton. Live history starts from those accepted verdicts.
- **Overnight questions** include a seeded set (three answered from the brief, one queued for Lagos morning) so the receipt’s “hours saved” is visible on a first load. New questions you ask are real and stored in app storage.
- Demo tickets carry labels such as `relay-demo` for compatibility. Please do not treat this project as a production backlog.

None of the above is hidden in the UI. If a card is using reconstructed data, it says so under the chart or list.

---

## 5. What “good” looks like (the video capture, Monday 12:18 WAT)

These figures come from the brief behind the demo video (San Francisco → Lagos, compiled at 11:18 UTC on Monday 30 November). Live numbers move with the clock; the rules do not.

| Area | What you should see |
| --- | --- |
| Handoff cost | **63.7 h** waited on a sleeping city since 18:00 WAT across 7 tickets = 60.4 h overnight (Ghost Hours) + 3.3 h since 09:00 WAT; ≈ $3,185 at $50/h. |
| 10-second card | Unblock SUN-8 (blocked 19h, since 17:40 WAT) · Ask Alex Chen (off shift, back 09:00 PT) · Finish SUN-1 · Leave closed SUN-5. |
| Ghost Hours | 8 events, 7 handoffs, 60.4 h waited overnight; ends at 09:00 WAT with the next move. |
| This week | **23.8 h** lost across 6 tickets (rows add up), 17 h saved by overnight answers. |
| Routing | SUN-8 and SUN-7: ask Alex when he wakes at 09:00 PT; the legal question: ask Tolu, awake now. |
| Overnight | 3 of 4 answered with citations; 1 queued for San Francisco's morning. |
| Score | **79 Steady**, provisional until Lagos accepts the baton; weekly 79, +2 vs last week. |

Time-zone tax is **not** “all hours the other city was asleep,” and it is not a person’s own overnight. If a ticket was waiting on San Francisco, hours when San Francisco was awake do not count.
