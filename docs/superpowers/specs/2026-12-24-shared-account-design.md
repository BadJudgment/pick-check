# Shared version: design

Status: approved by the user on 2026-12-24.

**Why:** the user wants to share the app, their odds credits and one history with a friend.

- **Separate from Gym Log:** its own free Supabase project.
- **Logins:** each person has one. The owner joins with a code the database setup prints. The friend joins with a one-time invite that lasts 7 days. The owner can remove them. Removed people lose access, but their past entries stay in the shared history.
- **Shared:** entries, payouts, hit rates, saved Claude takes, odds checks, and credits used per person.
- **Private to each person:** weekly limit and usual payouts. Each limit counts only that person's entries.
- **Editing:** you can change only your own entries and takes.
- **Odds key:** kept as a Supabase secret. The app never receives it. The function chooses the books and markets, so a caller can't raise the cost of a check.
- **Shared checks:** a check less than 10 minutes old is reused for free. "Check these again" accepts one up to 1 minute old.
- **Claude's take:** opens each person's own Claude account. A saved take is visible to both. Claude logins are never shared.
- **Offline:** changes save on the phone and upload later. Entries made before joining carry over.
- **Without Supabase settings,** the app works on one phone as before.

**Approaches considered:** (1) logins plus a function holding the key (chosen). (2) One shared login: can't remove someone without changing the password, and both would share one limit. (3) Giving the friend the key: exposes it and doesn't share history.
