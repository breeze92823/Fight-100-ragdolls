// A face for every class, in the style of the other icons.
const K = 'stroke="#1a0d14" stroke-width="3" stroke-linejoin="round"'
const EYES = '<circle cx="25" cy="39" r="3" fill="#1a0d14"/><circle cx="40" cy="39" r="3" fill="#1a0d14"/>'
const wrap = (skin, back, front, eyes = EYES, mouth = 'M26 49h13') => `<svg viewBox="0 0 64 64">${back}<rect x="13" y="14" width="38" height="42" rx="10" fill="${skin}" ${K}/>${eyes}<path d="${mouth}" fill="none" stroke="#1a0d14" stroke-width="3" stroke-linecap="round"/>${front}</svg>`
const HAIR = (c) => `<path d="M13 25c0-14 7-19 19-19s19 5 19 19z" fill="${c}" ${K}/>`
const S = '#f0c096'
export const CLASS_ART = {
  brawler: wrap(S, '', HAIR('#5b3420') + `<path d="M11 22h42v8H11zM11 26L2 22l3 12z" fill="#ff7a1a" ${K}/>`),
  waiter: wrap(S, '', `<path d="M8 20c2-12 44-16 48-4 0 6-46 12-48 4z" fill="#2a2f3c" ${K}/><path d="M32 58l-13-6v11zM32 58l13-6v11z" fill="#e0262b" ${K}/>`, EYES, 'M25 47c4 4 10 4 14 0'),
  chef: wrap(S, '', `<path d="M14 24V16C4 14 8 1 20 4c5-6 19-6 24 0 12-3 16 10 6 12v8z" fill="#fff" ${K}/><path d="M22 45c4-4 8 0 10 0s6-4 10 0c-4 5-8 2-10 2s-6 3-10-2z" fill="#5b3420"/>`, EYES, 'M29 52h6'),
  pitcher: wrap(S, '', `<path d="M13 24C13 10 20 6 32 6s19 4 19 18h10v6H13z" fill="#2f7bff" ${K}/><circle cx="31" cy="16" r="5" fill="#fff"/>`),
  bouncer: wrap('#c98e66', '', `<path d="M16 34h14v9H18zM34 34h14l-2 9H34zM30 36h4" fill="#15171d" ${K}/>`, '', 'M25 50h15'),
  rocker: wrap(S, `<path d="M22 18L24 2l5 9 4-11 4 11 6-8 0 16z" fill="#e0262b" ${K}/>`, '<path d="M13 46l-4 4M51 46l4 4" stroke="#ffd23d" stroke-width="4"/>', EYES, 'M23 46c6 8 13 8 18 0z'),
  dentist: wrap(S, '', HAIR('#d8dce2') + `<circle cx="32" cy="12" r="8" fill="#dff1ff" ${K}/><path d="M18 43h28v11H18z" fill="#8fdcff" ${K}/>`, EYES, 'M30 48h4'),
  landlord: wrap('#cfd8c4', '', `<path d="M17 18V-2h30v20zM6 18h52v6H6z" fill="#1f5f3c" ${K}/><path d="M17 11h30v6H17z" fill="#ffc531"/><circle cx="40" cy="38" r="8" fill="none" stroke="#ffc531" stroke-width="3"/><path d="M20 47c5-4 10 0 12 0s7-4 12 0c-4 5-9 2-12 2s-8 3-12-2z" fill="#d8dce2" ${K}/>`, EYES, 'M30 53h4').replace('0 0 64 64', '0 -4 64 68'),
}
export const EVENT_ART = {
  winter: `<svg viewBox="0 0 64 64"><rect x="13" y="20" width="38" height="38" rx="10" fill="#f0c096" ${K}/><path d="M10 26C12 6 34 0 56 12c-8 0-8 6-5 14z" fill="#e0262b" ${K}/><path d="M8 24h46v8H8z" fill="#fff" ${K}/><circle cx="56" cy="13" r="6" fill="#fff" ${K}/><circle cx="25" cy="39" r="3" fill="#1a0d14"/><circle cx="40" cy="39" r="3" fill="#1a0d14"/><path d="M14 44c10-4 26-4 36 0 0 14-8 17-18 17s-18-3-18-17z" fill="#fff" ${K}/></svg>`,
}
