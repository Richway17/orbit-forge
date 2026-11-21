# Orbit

Every distributed team pays a hidden time-zone tax: work that waits all night for someone asleep. Orbit measures that tax and shrinks it.

A Codegeist 2026 Forge app. See `/workspace/forge/CONCEPT.md` for the product decision, scoring map, bonus target, and demo storyline.

The app ID in `manifest.yml` was issued by `forge register`. Do not invent or replace it.

## Local checks

```bash
npm test
npm run build:ui
ATL_FORGE_ATTRIBUTION_SKILL_NAME=forge-app-builder forge lint
```

## After login

```bash
export FORGE_EMAIL='…'
export FORGE_API_TOKEN='…'   # not via chat
ATL_FORGE_ATTRIBUTION_SKILL_NAME=forge-app-builder forge lint
ATL_FORGE_ATTRIBUTION_SKILL_NAME=forge-app-builder forge deploy -e development
```
