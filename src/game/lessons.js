// The first trap a new player learns: the freezer, one short line at a time. A pure function of what
// is going on, so it can be tested. Returns { text, to?: {x, z, r} } or null when there is nothing to say.
// w: { left, boss, busy, inside (ragdolls in the freezer), solid, on, cold, cd, doors: [{x, z, nx, nz, open}],
//      dials: [{x, z}], me: {x, z, cold: in the freezer}, out: {x, z, r} = a place to step out to }
export function freezerLesson(w) {
  if (w.left > 97 || w.boss) return null
  const near = (l) => l.reduce((a, b) => (!a || Math.hypot(b.x - w.me.x, b.z - w.me.z) < Math.hypot(a.x - w.me.x, a.z - w.me.z) ? b : a), null)
  if (w.solid) return { text: ['They are ', 'SOLID ICE', '. Open up and hit hard!'], to: { ...near(w.doors), r: 1.6 } }
  if (w.on) {
    const open = w.doors.filter((d) => d.open)
    return open.length ? { text: ['The cold escapes! ', 'SHUT THE DOOR', ''], to: { ...near(open), r: 1.6 } } : { text: ['It is getting ', 'COLD', ' in there. Wait for the ice.'] }
  }
  if (w.busy || w.cd > 0) return null
  const open = w.doors.filter((d) => d.open)
  if (!w.inside && open.length === w.doors.length) return { text: ['Grab a fallen ragdoll and throw it into the ', 'FREEZER', ''], to: { ...near(w.doors), r: 1.2 } }
  if (w.me.cold) return { text: ['Now ', 'STEP OUT', ' of the freezer'], to: w.out }
  if (open.length) return { text: ['', 'SHUT THE DOORS', ` of the freezer: ${open.length} to go`], to: { ...near(open), r: 1.6 } }
  return { text: ['Turn the ', 'DIAL', ' to cold'], to: { ...near(w.dials), r: 1.2 } }
}
