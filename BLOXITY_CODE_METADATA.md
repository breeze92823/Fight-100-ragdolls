---
gameSlug: fight-100-ragdolls
canDie: true
hasScore: true
rewards: true
videoItems: true
badges: true
clientDir: .
buildCommand: npm run build
distDir: dist
notApplicable:
  gems: Nothing is ever sold for Gems, Robux or real money. Everything costs Cash earned by playing.
  gameStore: Same reason as gems.
  avatarPurchases: Same reason as gems. The game never sells avatar items.
---

# Fight 100 Ragdolls: answers for Bloxity

- **canDie: true** - losing all health is the "death": it opens the death screen, and a revive video ("GET BACK UP!") puts the player back where they fell. The 100 count is never lost.
- **hasScore: true** - boards: `kos` (total knockouts), `teeth` (teeth knocked out), `fastest` (fastest full clear), `week` (knockouts this week). Submitted by the game server only.
- **rewards: true** - rewarded placements `double-run` (double the Cash of one finished run) and `extra-spin` (one extra spin a day), plus the revive. Each token is verified and used once by the server.
- **videoItems: true** and **badges: true** - built, but switched off until the owner approves the lists in `APPROVALS.md`.
- Gameplay banners are off (`gameplay` is declared without `show`).
- The game sends no play time statistic, because Bloxity counts it itself.
