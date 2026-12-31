// The only place Bloxity URLs come from: the platform tells the page where it runs (prod, stage or
// local). Prod is the fallback when nothing was told. Never guess from the hostname.
const PROD = { env: 'prod', apiUrl: 'https://api.bloxity.io', playUrl: 'https://play.bloxity.io', portalUrl: 'https://bloxity.io', staticUrl: 'https://static.bloxity.io' }
export function boxityEnv() {
  try {
    const e = window.Legion?.SDK?.environment?.()
    if (e?.apiUrl) return e
  } catch {
    // Older SDK.
  }
  const told = window.BLOXITY_ENV
  return told?.apiUrl ? { ...PROD, ...told } : PROD
}
