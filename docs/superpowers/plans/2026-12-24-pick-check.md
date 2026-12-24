# Pick Check Implementation Plan

> **For agentic workers:** run natively with superpowers:executing-plans.

**Goal:** A home-screen web app that ranks PrizePicks, Underdog, Pick6 and ParlayPlay football picks by estimated win % when the user taps a button.

**Architecture:** Static site with no build step and no dependencies. Pure logic (`math.js`, `odds.js`, `store.js`) is separate from the screen code (`app.js`) and tested with `node --test`. The phone calls The Odds API directly.

**Spec:** `docs/superpowers/specs/2026-12-24-pick-check-design.md`

## Global constraints
- No monthly fee, no schedule, no server, no Claude tokens unless the user taps for Claude's take.
- At most 10 bookmakers per request (bills as one region). Six markets per game.
- Qualify: 3+ sportsbooks on the exact line and win % of at least 60.
- Storage keys start with `pickcheck.` and cache names with `pickcheck-`, because Gym Log shares the web address. Never delete another app's cache.
- Never commit or export the odds key.

## Review focus
1. A sportsbook lists only the over: the pick is marked rough, not dropped.
2. Names differ ("Marvin Harrison Jr." and "Marvin Harrison"): they still match.
3. Some games fail or credits run out partway: finished games still show, with a plain message.
4. A game has started: it can't be chosen and its picks are locked.
5. Raising the weekly limit midweek, including clearing it: starts next Monday.

## Tasks
- [x] **1. Math** (`src/math.js`, `tests/math.test.mjs`): `fairTwoWay`, `median`, `breakEven(payout,n)`, `hitDistribution(ps)`, `evaluate(ps,table)`, `powerTable(n,payout)`, `breakEvenTable(table)`.
- [x] **2. Odds** (`src/odds.js`, `tests/odds.test.mjs`): `parseGame(json)`, `cutoff(pick)`, `recheck(pick,fresh)`, `topPicks(picks)`, `getEvents`, `getGame`.
- [x] **3. Store** (`src/store.js`, `tests/store.test.mjs`): `weekStart`, `setLimit`, `activeLimit`, `spentThisWeek`, `canStake`, `record`, `exportData`, `importData`.
- [x] **4. Screens** (`index.html`, `src/app.js`, `src/style.css`): Picks, Entry, Record, Settings.
- [x] **5. Install and publish** (`manifest.webmanifest`, `sw.js`, `icons/`, `deploy.yml`, `README.md`): tests must pass before a deploy.
- [x] **6. Browser check** with a made-up odds feed at phone size: check, add, promo, save, limit block, settle, recheck, export.
