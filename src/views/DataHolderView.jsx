import React, { useState } from 'react'
import { Database, CheckCircle, XCircle, AlertTriangle, Loader } from 'lucide-react'
import PermitLookup from '../components/PermitLookup.jsx'
import PermitCard from '../components/PermitCard.jsx'
import { deriveStatus, getRevocationInfo } from '../services/permitService.js'

export default function DataHolderView() {
  const [permit, setPermit] = useState(null)
  const [source, setSource] = useState(null)
  const [registryResult, setRegistryResult] = useState(null)

  function handleResult(permit, src) {
    setPermit(permit)
    setSource(src)
    setRegistryResult(null)
  }

  return (
    <div>
      <div style={{ marginBottom: 28 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
          <Database size={20} color="var(--color-holder)" />
          <h2 style={{ fontSize: 20, fontWeight: 700 }}>Data Holder — Permit Verification</h2>
        </div>
        <p style={{ color: 'var(--color-text-muted)', maxWidth: 580 }}>
          Before granting a data user access to your dataset, verify their EHDB permit is valid
          and has not been revoked or expired.
        </p>
      </div>

      <div style={{ background: 'var(--color-surface)', borderRadius: 'var(--radius)',
                    border: '1px solid var(--color-border)', padding: 20, marginBottom: 24,
                    boxShadow: 'var(--shadow)' }}>
        <div style={{ fontWeight: 600, marginBottom: 12 }}>Look up a permit</div>
        <PermitLookup onResult={handleResult} placeholder="Enter permit ID provided by data user…" />
      </div>

      {permit && (() => {
        const status = deriveStatus(permit)
        return (
          <>
            <AccessDecision permit={permit} status={status} registryResult={registryResult} />
            <div style={{ marginTop: 20 }}>
              <div style={{ fontWeight: 600, marginBottom: 12, fontSize: 13,
                            color: 'var(--color-text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                Full Permit Details
              </div>
              <PermitCard permit={permit} source={source} onRegistryResult={setRegistryResult} />
            </div>
          </>
        )
      })()}
    </div>
  )
}

function AccessDecision({ permit, status, registryResult }) {
  // Wait for the live public-register check before declaring access may be
  // granted — registryResult is null only until that check resolves (it's
  // always a populated object afterward, even on the unreachable/offline
  // fallback path), so this closes the race where a revoked-live permit
  // could briefly show "may be granted" before the result comes back.
  if (registryResult === null) {
    return (
      <div style={{
        background: 'var(--color-bg)', border: '2px solid var(--color-border)',
        borderRadius: 'var(--radius)', padding: '16px 20px',
        display: 'flex', alignItems: 'center', gap: 14, color: 'var(--color-text-muted)',
      }}>
        <Loader size={20} style={{ animation: 'spin 1s linear infinite', flexShrink: 0 }} />
        <div style={{ fontSize: 14 }}>Checking public register before showing an access decision…</div>
      </div>
    )
  }

  // Prefers the live public-register result over the local status derivation
  // — the same precedence PermitCard's own badge uses (see its comment) — so
  // a permit revoked live in open-daams but absent from the local
  // REVOCATION_REGISTRY mock still correctly blocks access here.
  const liveRevoked = registryResult?.reachable && registryResult?.found && registryResult.revoked
  const isRevoked = liveRevoked || status === 'revoked'
  const revInfo = liveRevoked
    ? { revokedAt: registryResult.revocationAt, reason: registryResult.revocationReason }
    : (status === 'revoked' ? getRevocationInfo(permit.permitId) : null)

  const isValid = status === 'valid' && !isRevoked

  const Icon  = isValid ? CheckCircle : isRevoked ? XCircle : AlertTriangle
  const color = isValid ? 'var(--color-valid)' : isRevoked ? 'var(--color-revoked)' : 'var(--color-expired)'
  const bg    = isValid ? 'var(--color-valid-bg)' : isRevoked ? 'var(--color-revoked-bg)' : 'var(--color-expired-bg)'

  const headline = isValid
    ? 'Access may be granted'
    : isRevoked
    ? 'Access must be denied — permit revoked'
    : 'Access must be denied — permit expired'

  const detail = isValid
    ? 'This permit is currently valid. Confirm the application reference matches your own records before granting access.'
    : isRevoked && revInfo
    ? `This permit was revoked on ${new Date(revInfo.revokedAt).toLocaleDateString('en-GB')}. Reason: ${revInfo.reason}`
    : `This permit expired on ${new Date(permit.validUntil).toLocaleDateString('en-GB')}. The data user must apply for a renewal.`

  return (
    <div style={{
      background: bg, border: `2px solid ${color}`,
      borderRadius: 'var(--radius)', padding: '16px 20px',
      display: 'flex', alignItems: 'flex-start', gap: 14,
    }}>
      <Icon size={24} color={color} style={{ flexShrink: 0, marginTop: 1 }} />
      <div>
        <div style={{ fontWeight: 700, fontSize: 15, color, marginBottom: 4 }}>{headline}</div>
        <div style={{ fontSize: 13, color: 'var(--color-text)' }}>{detail}</div>
        {isValid && (
          <div style={{ marginTop: 10, fontSize: 13, color: 'var(--color-text)' }}>
            <div>
              <span style={{ color: 'var(--color-text-muted)' }}>Permit ID: </span>
              <span style={{ fontFamily: 'monospace' }}>{permit.permitId}</span>
            </div>
            <div>
              <span style={{ color: 'var(--color-text-muted)' }}>Application ID: </span>
              <span style={{ fontFamily: 'monospace' }}>{permit.applicationId}</span>
            </div>
          </div>
        )}
        {isValid && permit.grantedDatasets.length > 0 && (
          <div style={{ marginTop: 10 }}>
            <div style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase',
                          letterSpacing: '0.05em', color: 'var(--color-text-muted)', marginBottom: 4 }}>
              Dataset(s) to be delivered
            </div>
            {permit.grantedDatasets.map(group => (
              <div key={group.dataHolderName} style={{ marginBottom: 6 }}>
                <div style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--color-text)' }}>{group.dataHolderName}</div>
                <ul style={{ margin: '2px 0 0 18px', padding: 0, fontSize: 13, color: 'var(--color-text)' }}>
                  {group.datasets.map(ds => (
                    <li key={ds.name} style={{ marginBottom: 4 }}>
                      {ds.name}
                      {ds.url && (
                        <>
                          {' — '}
                          <a href={ds.url} target="_blank" rel="noreferrer">{ds.url}</a>
                        </>
                      )}
                      {(ds.datasetId || ds.catalogId || ds.distributions?.length > 0) && (
                        <div style={{ fontSize: 11.5, color: 'var(--color-text-muted)', fontFamily: 'monospace' }}>
                          {ds.datasetId && <div>dataset: {ds.datasetId}</div>}
                          {ds.catalogId && <div>catalogue: {ds.catalogId}</div>}
                          {ds.distributions?.map(d => (
                            <div key={d.distributionId}>distribution: {d.title || d.distributionId}</div>
                          ))}
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
