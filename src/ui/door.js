// The garage door that comes down between two places. Never a loading screen: under a second.
import { el } from './dom.js'

export class Door {
  constructor() {
    this.e = el('div', { id: 'door' }, el('i'), el('b', { text: '' }))
    document.body.append(this.e)
  }
  // Resolves when nothing of the old place can be seen any more.
  close(text = '') {
    this.e.lastChild.textContent = text
    this.e.classList.remove('snap')
    this.e.classList.add('on')
    return new Promise((r) => setTimeout(r, 260))
  }
  // At once, for changes nobody asked for (a new connection).
  snap() {
    this.e.classList.add('snap', 'on')
  }
  open() {
    this.e.classList.remove('snap', 'on')
  }
  get closed() {
    return this.e.classList.contains('on')
  }
}
