# Pick Check: design

Status: button version approved by the user on 2026-12-24. Replaces the scheduled-card design. Moves into the app's own repository once that exists.

## Why
A phone app to open when a bet makes sense, usually when PrizePicks, Underdog or another app runs a higher-payout promo. It answers "what's best right now, and why", leaning toward safer picks of any type, even at a lower payout. Not a goblins-only tool.

## Rules that came from the user
- No monthly fee.
- Separate from Gym Log.
- Nothing runs on a schedule. No Claude tokens unless they tap for Claude's take.
- Lines move as kickoff nears and during games, and the app has to handle that.
- Football first.

## Not doing
- Scheduled runs, public cards, or an in-app Claude service billed per use.
- Placing bets, reading betting accounts, or rating live lines.

## Approaches considered
1. **Button in the app, with an optional hand-off to Claude (chosen).** Tokens are used only on request.
2. Scheduled card. Rejected: too much usage for someone who doesn't bet every week.
3. In-app Claude button. Rejected: billed separately.

## Check picks (no Claude tokens)
- Choose NFL or college, then games. The credit cost shows before the tap.
- Stats: passing yards, rushing yards, receptions, each with standard and alternate lines. Up to 6 credits a game, 500 free a month, so about 80 games.
- One request per game names at most 10 books, which bills as one region: PrizePicks, Underdog, Pick6, ParlayPlay and up to 6 sportsbooks from the free plan.
- Shows up to 5 safest picks, highest win % first, with the rest behind "show more".
- To qualify: at least 3 sportsbooks on that exact line, and 60% or better. If few qualify, it shows few.
- Each pick shows app, player, line, win %, break-even %, number of books, cutoff and a plain reason built from the odds. It states that injuries are not included.

## Claude's take (tokens only when tapped)
- Copies a prompt with the shortlist, numbers, odds time and any promo, then opens Claude. Copying is the fallback if the text can't be pre-filled.
- The prompt asks for injuries, role, matchup and weather, what to play and why, what could go wrong, and what to leave off.
- The prompt says not to change win percentages on a hunch.

## The numbers
- **Win %:** per book with both sides posted, scale the two implied percentages to total 100%. Take the median across books.
- **Only the over posted:** remove a cut estimated from that book's two-sided lines, and label it "rough".
- **Break-even:** payout to the power of -1/number of picks. 3 picks: 55.0% at 6x, 48.1% at 9x.
- **Goblins and adjusted picks:** the feed gives goblins a placeholder price, so use the payout the user types. Until then, show the lowest payout worth taking.
- **Flex:** worked out from the payout table the user confirms.
- **Same-game picks:** warn that the combined chance assumes independence.

## Line changes
- Every pick has a cutoff, such as "Good at 39.5 or lower. Skip at 40.5."
- "Check again" re-reads that game and marks picks Still good, Moved or Gone. The age of the odds is always visible, with a nudge after 60 minutes and after inactives (about 90 minutes before kickoff).
- Saving an entry asks for the line and payout actually received.
- Picks lock at kickoff.

## Promo box
- Boosted payout and maximum stake. Shows break-even before and after, expected profit, and "worth it" or "skip".
- Apps not in the feed: type the promo's odds or payout by hand.

## Entries, record and limit
- **Entry builder:** picks, stake, payout, chance of cashing, break-even, expected profit or loss.
- **Record:** the user taps hit, miss or void. Predicted against actual hit rate and profit, split by app, pick type and promo. Says when there are too few results to judge.
- **Weekly limit:** resets Monday. Entries over it can't be saved. Lowering is immediate; raising starts the next week. The screen shows 1-800-GAMBLER.

## How it's made
- Home-screen web app, new public repository, free GitHub Pages hosting. No server and no accounts.
- The odds key, entries, limit and record stay on the phone, with export and import. Exports leave out the key.
- The phone calls The Odds API directly, which allows browser requests.

## To prove before relying on it
- A real check with the user's own key: goblin lines, Underdog multipliers and credit costs match the documentation.
- Tests for cut removal, break-even, cutoff, promo math, spending limit and week reset.
