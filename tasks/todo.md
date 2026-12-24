# Open items

Analytics is built. This is what was left when its plan was closed; the full plan is in git history.

## To check against Robylon during a shift
- [ ] Chats per agent: compare three agents with the Robylon dashboard.
- [ ] Queue: compare the count with the inbox while chats are waiting. It alerts above 15.
- [ ] Morning pull list, with a current roster.
- [ ] Toggle report: one saved evening matches Robylon for three agents.
- [ ] Overdue chats: open two flagged chats in Robylon.

## Not built
- [ ] "Keep open" exception: a TL marks a chat keep-open (saved with their name) or undoes it; marked chats leave the overdue list.
- [ ] Drop `robylon_sync_runs`, which nothing reads. Needs approval, the data is lost. Do **not** drop `robylon_connections` or `robylon_tickets`: Analytics and RCA use them.

## Open questions
1. Is `ONLINE` toggle on, and `UNAVAILABLE` break, call or meet?
2. What is the TAT for "open past TAT"? The flag is left out until then.
3. Who counts as a "new IR"?
4. Is a signed-in page enough for "posted for everyone", or should the report be on the public link too?
