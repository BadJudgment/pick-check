# Pick Check

Checks which football picks on PrizePicks, Underdog, DK Pick6 and ParlayPlay are most likely to hit, and whether the payout is worth it. Nothing runs until you tap the button.

- **Win %** comes from sportsbook odds on the exact same line, with the sportsbook's cut removed.
- **Entry builder** shows the break-even, chance of cashing and expected profit, including promos.
- **History** shows what entries paid and compares predicted with actual hit rates. Search it by player or team.
- **Weekly limit** blocks saving entries that go over it.
- **Get Claude's take** opens Claude with the shortlist filled in. It is the only part that uses Claude tokens.

## Setup
1. **Settings → Pages → Source:** choose **GitHub Actions**, then run the **Test and publish** workflow.
2. Open the site in Safari, tap **Share → Add to Home Screen**, and open it from there.
3. Get a free key from [The Odds API](https://the-odds-api.com/) and paste it into the app's Settings. Never commit it.

A check uses up to 6 of the 500 free monthly credits per game. Without sharing, your key, entries and limit stay on your phone.

## Sharing with a friend (optional)
You both get your own login, and share history, odds checks, credits and saved Claude takes. Weekly limits stay private. The odds key stays in Supabase, so your friend never sees it.

This repository is already connected to its own Supabase project (see `src/config.js`). These steps are for setting up a new one.

1. **New project:** create one at [supabase.com](https://supabase.com). Don't use Gym Log's.
2. **Database:** open **SQL Editor**, paste all of [`supabase/schema.sql`](supabase/schema.sql) and tap **Run**, once. Copy the **owner code** it shows.
3. **Odds function:** open **Edge Functions → Deploy a new function → Via Editor**. Name it exactly `odds`, replace the sample with all of [`supabase/functions/odds/index.ts`](supabase/functions/odds/index.ts), and deploy.
4. **Odds key:** in Edge Functions' **Secrets**, add `ODDS_API_KEY` with your key from The Odds API.
5. **Sign-in:** under **Authentication**, turn **Confirm email** off, and set the **Site URL** to the app's address.
6. **Connect the app:** in this repository, open **Settings → Secrets and variables → Actions → Variables**. Add `SUPABASE_URL` (the project URL) and `SUPABASE_ANON_KEY` (the publishable or anon key, never a secret key). Then run **Test and publish**.
7. **Join:** in the app's Settings, create an account and enter the owner code. Then tap **Invite a friend**.

Free Supabase projects pause after about a week without use. Tap **Restore** in the dashboard to wake one up.

## Development
No build step. `npm test` runs the logic tests. `npm run test:db` checks the sharing rules and needs Postgres. Serve the folder with any static server to open the app.

Estimates can be wrong. If betting stops being fun, call or text 1-800-GAMBLER.
