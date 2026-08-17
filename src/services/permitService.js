// Real Ed25519 verification against the open-daams public signing key.
// open-daams has no public deployment yet, so the primary source is a static
// JWKS file committed to its repo (fetched via raw.githubusercontent.com);
// the bundled key below is the offline fallback.
// TODO: once open-daams is deployed somewhere reachable, point JWKS_URL at
// its live `/.well-known/jwks.json` route instead.

import * as ed from '@noble/ed25519'
import { sha512 } from '@noble/hashes/sha512'

// Required by @noble/ed25519 v2 when crypto.subtle is unavailable or restricted.
ed.etc.sha512Sync = (...m) => sha512(...m)

const JWKS_URL       = 'https://raw.githubusercontent.com/mdevalk/open-daams/main/public/jwks/jwks.json'
const JWKS_CACHE_KEY = 'hdab_jwks_cache'
const JWKS_CACHE_TTL = 60 * 60 * 1000 // 1 hour

const BUNDLED_PUBLIC_KEY = {
  kty: 'OKP', crv: 'Ed25519', kid: 'open-daams-nl-signing-key-2026-v1',
  use: 'sig', alg: 'EdDSA',
  x: 'JOu9hHNvuFFi0kwtgrPCXQ1OzqUMF8KwQPHO93uvVXs',
}

// Same "no public deployment yet" situation as JWKS_URL above — points at a
// local dev instance for now.
// TODO: once open-daams is deployed somewhere reachable, point this at its
// live origin instead.
const REGISTRY_BASE_URL = 'http://localhost:3000'

// open-daams is a single-tenant reference implementation for a fictional
// "HDAB-NL" — issuer identity is looked up locally by kid, not trusted from
// the permit document itself.
const HDAB_ISSUERS = {
  'open-daams-nl-signing-key-2026-v1': {
    name: 'Health Data Access Body Nederland (HDAB-NL)',
    country: 'NL',
  },
}

// Revocation is tracked server-side; the permit document's own status/
// revocationAt fields are informational only and are never trusted here —
// status is always re-derived below.
const REVOCATION_REGISTRY = {
  'DP-NL-2025-0201': {
    revokedAt: '2026-05-10T14:22:00Z',
    reason: 'Data user failed to comply with output checking procedures',
  },
}

// Derive the effective status from validity dates and the local revocation
// registry. The permit document's own `status` field is never read here.
export function deriveStatus(permit) {
  if (REVOCATION_REGISTRY[permit.permitId]) return 'revoked'
  if (new Date(permit.validUntil) < new Date()) return 'expired'
  return 'valid'
}

export function getRevocationInfo(permitId) {
  return REVOCATION_REGISTRY[permitId] || null
}

// The fixed subset of fields covered by the signature — must match
// open-daams's `canonicalPermitPayload` (src/lib/permit-signing.ts) exactly.
// Gotcha: open-daams derives issuedAt/validFrom/validUntil via
// `date.toISOString()`, which always includes millisecond precision
// (".000Z", not "Z") — a permit object with second-precision timestamps
// will fail verification even though the signature itself is correct.
// speOperator (added later, with `type` nested inside it) is signed too —
// R13.0.1, the designated SPE/operator is part of what the permit grants.
// researcher/outputController (added later still) are signed for the same
// reason — each granted dataset's storageLocation (inside grantedDatasets
// itself) is who's authorised to write the data and where; researcher/
// outputController are who's authorised to process/check it in the SPE.
// Both are fixed at issuance in open-daams, unlike ordinary authorised
// persons added afterward, which stay unsigned there too.
function canonicalPayload(permit) {
  return {
    permitNumber:     permit.permitNumber,
    version:          permit.version,
    applicationId:    permit.applicationId,
    issuedAt:         permit.issuedAt,
    validFrom:        permit.validFrom,
    validUntil:       permit.validUntil,
    grantedDatasets:  permit.grantedDatasets,
    speOperator:      permit.speOperator ?? null,
    researcher:       permit.researcher ?? null,
    outputController: permit.outputController ?? null,
    issuerKid:        permit.issuerKid,
  }
}

// Deterministic JSON: recursively sort object keys before stringifying, so
// the signed bytes never depend on property order. Must match open-daams's
// own stableStringify exactly — that's what actually produced the signature,
// not the field order this object literal happens to be written in.
function stableStringify(value) {
  if (Array.isArray(value)) {
    return `[${value.map(stableStringify).join(',')}]`
  }
  if (value !== null && typeof value === 'object') {
    const entries = Object.entries(value).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${stableStringify(v)}`).join(',')}}`
  }
  return JSON.stringify(value)
}

function fromBase64Url(b64) {
  const b64std = b64.replace(/-/g, '+').replace(/_/g, '/')
  return Uint8Array.from(atob(b64std), c => c.charCodeAt(0))
}

async function fetchJwks() {
  try {
    const cached = JSON.parse(localStorage.getItem(JWKS_CACHE_KEY) || 'null')
    if (cached && Date.now() - cached.fetchedAt < JWKS_CACHE_TTL) return cached.keys
  } catch {}

  try {
    const res = await fetch(JWKS_URL, { signal: AbortSignal.timeout(5000) })
    if (!res.ok) throw new Error('fetch failed')
    const { keys } = await res.json()
    localStorage.setItem(JWKS_CACHE_KEY, JSON.stringify({ keys, fetchedAt: Date.now() }))
    return keys
  } catch {
    return [BUNDLED_PUBLIC_KEY]
  }
}

export async function verifySignature(permit) {
  await new Promise(r => setTimeout(r, 200))

  const issuerInfo = HDAB_ISSUERS[permit.signingKeyId]

  if (!permit.signature || !permit.signingKeyId) {
    return { valid: false, issuer: issuerInfo || null, kid: permit.signingKeyId || null, algorithm: 'Ed25519' }
  }

  try {
    const keys   = await fetchJwks()
    const keyJwk = keys.find(k => k.kid === permit.signingKeyId)
    if (!keyJwk) return { valid: false, issuer: issuerInfo || null, kid: permit.signingKeyId, algorithm: 'Ed25519' }

    const publicKeyBytes = fromBase64Url(keyJwk.x)
    const encoded         = new TextEncoder().encode(stableStringify(canonicalPayload(permit)))
    const sigBytes         = fromBase64Url(permit.signature)
    const valid            = await ed.verify(sigBytes, encoded, publicKeyBytes)

    return { valid, issuer: issuerInfo || null, kid: keyJwk.kid, algorithm: 'Ed25519' }
  } catch {
    return { valid: false, issuer: issuerInfo || null, kid: permit.signingKeyId, algorithm: 'Ed25519' }
  }
}

export async function checkRevocation(permit) {
  await new Promise(r => setTimeout(r, 300))
  const info = REVOCATION_REGISTRY[permit.permitId]
  if (info) return { revoked: true, revokedAt: info.revokedAt, reason: info.reason }
  return { revoked: false }
}

// Live check against open-daams's public register: is this permit still the
// current version, and has it been revoked? Note "expired" is deliberately
// NOT checked here — that stays a local, client-side comparison against
// validUntil (see deriveStatus above), no server round-trip needed for it.
//
// Three outcomes, distinguished so the UI can be honest about which one
// happened rather than collapsing them into a single true/false:
//   - reachable, found: live currentVersion/revoked/etc.
//   - reachable, 404 (not in the public register, e.g. not yet published):
//     reported as its own status, no fallback — this is a real answer, not
//     a failure.
//   - unreachable (network error/timeout, e.g. open-daams isn't running):
//     falls back to the local REVOCATION_REGISTRY for revocation only;
//     "latest version" is reported unknown rather than guessed, since
//     there's no offline source for it.
export async function checkRegistryStatus(permit) {
  try {
    const res = await fetch(
      `${REGISTRY_BASE_URL}/api/public/permits/${encodeURIComponent(permit.permitNumber)}/status`,
      { signal: AbortSignal.timeout(5000) },
    )
    if (res.status === 404) {
      return { reachable: true, found: false }
    }
    if (!res.ok) throw new Error(`registry returned ${res.status}`)

    const data = await res.json()
    return {
      reachable: true,
      found: true,
      isLatest: data.currentVersion === permit.version,
      currentVersion: data.currentVersion,
      revoked: data.revoked,
      revocationReason: data.revocationReason,
      revocationAt: data.revocationAt,
    }
  } catch {
    const local = REVOCATION_REGISTRY[permit.permitId]
    return {
      reachable: false,
      found: null,
      isLatest: null,
      currentVersion: null,
      revoked: Boolean(local),
      revocationReason: local?.reason ?? null,
      revocationAt: local?.revokedAt ?? null,
    }
  }
}

export function getIssuerInfo(kid) {
  return HDAB_ISSUERS[kid] || null
}

export function getStatusLabel(status) {
  switch (status) {
    case 'valid':   return 'Valid'
    case 'expired': return 'Expired'
    case 'revoked': return 'Revoked'
    default:        return 'Unknown'
  }
}
