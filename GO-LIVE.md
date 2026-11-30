# Orbit go-live checklist (prepared 30 Nov 2026; steps 1–2 executed 13:20–13:30 WAT, Devpost pending)

Production deploy and push were approved and run on 30 Nov. Devpost waits for the YouTube link.

## 0. Pre-flight
- [ ] Watch `video/final/orbit-demo-v3.mp4` (2:22.7, 6.5 MB) with sound. Check "SUN-8" is said "sun eight" and that the music sits quietly under the voice.
- [x] Saved-hours gap fixed (dev 4.14.0, production 2.5.0): seeded demo answers now recompute their saved hours from the current time on every load (`questions/queue.js`, test `overnight-demo-hours.test.js`). Real questions keep the hours saved when they were answered.
- [ ] `cd app && npm test` (176/176 at dev 4.13.0) and `forge lint` clean.

## 1. Production deploy (command prepared, not run)
```bash
cd /workspace/forge/app
# FORGE_EMAIL and FORGE_API_TOKEN exported from local secrets (never committed or printed)
ATL_FORGE_ATTRIBUTION_SKILL_NAME=forge-app-builder forge lint
npm test
ATL_FORGE_ATTRIBUTION_SKILL_NAME=forge-app-builder forge deploy --environment production --non-interactive
# Scopes are unchanged since the last production release (read:jira-work, write:jira-work, storage:app), so no upgrade should be needed.
# Only if `forge install list` shows the production install as out of date:
ATL_FORGE_ATTRIBUTION_SKILL_NAME=forge-app-builder forge install --upgrade --environment production --site one-atlas-pyzu.atlassian.net --product jira --non-interactive
```
After the deploy: open the production Orbit tab (no Dev badge), click **Load Lagos–SF demo**, and ask the production Orbit agent "What happened while I slept?" Check the blocker "say" lines and that 60.4 h and 63.7 h appear together. The Rovo agent key changed to `orbit-agent`, so old production chats with the previous agent won't continue. Start a new chat.

## 2. Git commit and push plan (not run)
Branch `main` → `origin https://github.com/Richway17/orbit-forge.git`.
```bash
cd /workspace/forge
git add app/manifest.yml app/src app/test app/scripts app/static/relay-ui/src app/static/relay-ui/preview-v4.html app/static/relay-ui/vite.v4.config.js
git add README.md DEVPOST.md TESTING-NOTES.md CONCEPT.md VIDEO-SCRIPT-V3.md GO-LIVE.md
git add shots/v9/*.png video/final/orbit-demo-v3.mp4 video/final/orbit-demo-v3.srt
git status --short    # check: no .secrets, no node_modules, no shots/v9-live (Jira screenshots with account names), no video/full or video/test-clip working files
git commit -m "Orbit v4.13: shared fresh brief, night handoff cost, Ghost Hours lanes, Rovo since-times, demo video v3"
git push origin main
```
Leave out: `shots/v9-live/`, `video/full/` (frames, VO and working files), `video/test-clip/`, `video/orbit-x-cut.mp4`, `video/X-POST.md`, `render-v*.sh` (optional), and the old 4K files (keep or `git rm` them to slim the repo; the README no longer links them).

## 3. Devpost (draft in DEVPOST.md → "Go-live: Devpost fields to update")
- Upload the video to YouTube and replace the demo link.
- Paste the updated How we built it, Challenges, Accomplishments, What's next and Testing step 4 paragraphs.
- Optional gallery refresh from `shots/v9/`.
- Deadline: 22 Dec 2026, 21:00 WAT.
