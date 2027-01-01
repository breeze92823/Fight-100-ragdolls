// How every map is drawn, by the id in shared/maps.js. A map has one look per floor.
import { LOOK as restaurant } from './restaurant.js'
import { LOOK as school } from './school.js'
import { LOOKS_TOWER as tower } from './tower.js'

export const LOOKS = { restaurant: [restaurant], school: [school], tower }
