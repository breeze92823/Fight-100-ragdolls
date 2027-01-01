// Copies the shared rules from the client (the source of truth) to the server repo next to it and
// stores their hash in both, so each repo's test notices a copy that was edited by hand.
import { createHash } from 'node:crypto'
import { cpSync, existsSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const here = fileURLToPath(new URL('../src/shared/', import.meta.url))
const server = fileURLToPath(new URL('../../Fight-100-ragdolls-backend/src/shared/', import.meta.url))

export function sharedHash(dir) {
  const h = createHash('sha256')
  // With the folders inside it, or a copy of a map edited by hand would go unnoticed
  for (const f of readdirSync(dir, { recursive: true }).map((f) => f.replaceAll('\\', '/')).filter((f) => f.endsWith('.js')).sort()) h.update(f + '\n' + readFileSync(dir + f, 'utf8').replace(/\r\n/g, '\n'))
  return h.digest('hex')
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  writeFileSync(here + 'HASH', sharedHash(here) + '\n')
  if (!existsSync(fileURLToPath(new URL('../../Fight-100-ragdolls-backend/src/', import.meta.url)))) throw new Error('server repo not found next to this one')
  rmSync(server, { recursive: true, force: true })
  cpSync(here, server, { recursive: true })
  console.log('shared rules copied, hash', sharedHash(server).slice(0, 12))
}
