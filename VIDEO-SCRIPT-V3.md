# Orbit demo video v3: full script outline (not rendered)

**Target length:** 4:20 to 4:40. Hard cap 4:59.
**Voice:** en-US-AndrewNeural, rate -4%, pitch -2 Hz, 1.04x tempo in the mix. VO at -16 LUFS, true peak under -1.5 dBTP, pad bed at about -34 LUFS.
**Picture:** real Orbit UI only (v9 renders at 2x, plus fresh live captures of Jira and Rovo). 1920x1080, 30 fps. App background #0B0B0E, so UI plates sit flush.
**Type:** Inter Tight (display) and Inter (UI, captions, kickers), the same family as the app. Captions always on, Inter SemiBold 40 px, balanced two-line wrap.
**Chrome:** Orbit ring lockup top left; a tracked chapter kicker top right that crossfades at each chapter.
**Numbers rule:** every figure in the VO and on screen is read off the capture made for that scene. Both directions are valid. The figures below are from the 12:18 WAT capture (San Francisco → Lagos).
**Never:** the name "Relay", hashtags, stock footage, or Rovo text that wasn't captured live.

Test clip (`video/test-clip/out/orbit-test-clip.mp4`) = scenes 1 to 3 below, 0:00 to 0:31.

---

### 1. The tax (0:00–0:06)
Picture: two city tiles at the same instant: Lagos 18:00 WAT, off shift (dims); San Francisco 09:00 PT, on shift.
VO: "Every distributed team pays a hidden tax: work that waits all night for someone who's asleep."

### 2. Handoff cost (0:06–0:13)
Picture: real cost card, slow push-in.
VO: "Orbit measures it. Since six p.m. in Lagos: sixty-three point seven hours of waiting."
On screen: 63.7 h · since 18:00 WAT · 7 tickets · 60.4 h overnight (Ghost Hours) + 3.3 h since 09:00 WAT.

### 3. Ghost Hours → next move (0:13–0:31)
Picture: the replay scrubbed 18:00 → 09:00 using 97 real render positions, then a push into the next-move panel. Ring on "Have Rovo write it".
VO: "Ghost Hours replays that night, while Lagos slept: every handoff, and every hour a ticket sat waiting." / "At nine, Orbit hands you the next move: unblock SUN-8 first, and ask Alex when he's back." / "Or hand it to Rovo, and it saves the rewrite back to the page."

### 4. Rovo writes it, live (0:31–0:55)
Picture: **fresh live capture** of the agent named Orbit (Dev badge cropped out, or the production agent after an approved deploy). Show the prompt "What happened while I slept?", the "Please review / Save the next move" confirmation, Confirm, then the page badge "Written by Rovo".
VO: "Rovo reads the same replay. It asks before it writes anything, and once you confirm, the page shows the move as written by Rovo, with the same numbers: blocked nineteen hours, since five-forty."

### 5. The 10-second handoff (0:55–1:20)
Picture: the 10-second card: Unblock / Ask / Finish / Leave closed, with the "since 17:40 WAT" subline.
VO: "If you only have ten seconds: what's stuck and since when, who can unstick it and when they're back, what's nearly done, and the one decision not to reopen."

### 6. Don't wake them + the handoff note (1:20–1:55)
Picture: the open handoff note, the "Don't wake them" row (Alex: hold until 09:00 PT), then Post to 4 tickets. The log updates instantly.
VO: "The handoff note is written for you, most urgent first. Orbit won't ping anyone who's asleep, it holds the message until they start, and posting comments on the tickets themselves."

### 7. Cost, honestly measured (1:55–2:25)
Picture: the cost card split line, the rate editor ($50/h), then the "Live" line.
VO: "Hours come first; dollars are only a translation at your own rate. Orbit counts weekday hours a ticket waited while the city it needed was off shift, and the meter moves only while someone is still asleep."

### 8. This week (2:25–2:55)
Picture: Full brief → This week card (23.8 h lost · 17 h saved by overnight answers), rows that add up, the "Missed Alex … back 09:00 PT" line.
VO: "Across the week, the same rule: twenty-three point eight hours lost to the gap, and seventeen saved by questions answered overnight. Every row adds up to the total."

### 9. Who's awake and actually knows (2:55–3:25)
Picture: the routing card: Ask Alex (wakes 09:00 PT); the legal question goes to Tolu, who is awake now.
VO: "Knowing a city is awake isn't enough. Orbit finds the person with evidence, from assignees, comments and similar closed tickets, and says when they're back."

### 10. Overnight answers with citations (3:25–3:55)
Picture: overnight list (3 of 4 answered), then ask "Is the v2 API final?" live and get the cited answer.
VO: "Some questions shouldn't wait at all. Orbit answers from locked decisions on the tickets, cites the key, and holds anything it can't support for the other city's morning."

### 11. A score the next city signs (3:55–4:20)
Picture: the handoff score, then Accept the baton (score validated), then the weekly trend.
VO: "And a score the next city has to stand behind: provisional until they accept the baton, and lower if they flag the handover."

### 12. Close (4:20–4:35)
Picture: the Tonight page at full width, then the Orbit lockup.
VO: "That's the time-zone tax. Orbit measures it, replays it, and hands you the next move."
End card, no voice: Orbit — Measures the time-zone tax. Helps you shrink it.

---

## Production notes
- Capture both directions. Use one direction for the film and keep every figure in it from that single capture.
- Reuse `video/test-clip/compose.py` (camera, feather, captions, chapter kicker) for scenes 4 to 12.
- Replace the old Rovo stills in `video/rovo/`: they show "Relay" and the old 2-ticket data.
- Keep UI plates at 1.0 to 1.15x of a 2x render so text stays sharp.
