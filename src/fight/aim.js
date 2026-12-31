// Aim help, as pure functions (tested). The player's finger always wins: help never holds the view on a
// ragdoll the player is turning away from.
const BODY = 0.3 // m: half as wide as a ragdoll

export const covers = (angle, dist) => angle <= BODY / dist // the crosshair is on the body
// How well a ragdoll fits the crosshair: the lowest wins, Infinity = not meant. Under the crosshair the
// nearest wins, else the smallest angle. Close ragdolls look big, so the room beside them shrinks.
export function aimScore(angle, dist, cone) {
  if (covers(angle, dist)) return dist / 1000 - 1
  return angle - BODY / dist < cone * Math.min(1, dist / 4) ? angle : Infinity
}
// What the finger turned lately (rad), forgetting quickly, so a trembling thumb does not count.
export const drift = (was, turned, dt) => was * Math.exp(-8 * dt) + turned
// Is the finger turning away from where the help wants to go?
export const turnsAway = (moved, want) => Math.abs(moved) > 0.012 && moved * want < 0
