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

A check uses up to 6 of the 500 free monthly credits per game. Your key, entries and limit stay on your phone.

## Sharing
Anyone can use the same link. Each person adds their own free odds key, and their entries and limit stay on their own phone.

## Development
No build step. `npm test` runs the logic tests. Serve the folder with any static server to open the app.

Estimates can be wrong. If betting stops being fun, call or text 1-800-GAMBLER.
