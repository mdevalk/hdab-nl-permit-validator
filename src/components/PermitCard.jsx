import React, { useEffect, useState } from 'react'
import { CheckCircle, XCircle, AlertTriangle, FileText, Building2, BadgeCheck, ShieldAlert, Shield, Loader, Globe, FolderOpen, History, WifiOff, HelpCircle } from 'lucide-react'
import { verifySignature, checkRegistryStatus, deriveStatus, getRevocationInfo } from '../services/permitService.js'

const STATUS_CONFIG = {
  valid:   { icon: CheckCircle,   color: 'var(--color-valid)',   bg: 'var(--color-valid-bg)',   label: 'Valid' },
  expired: { icon: AlertTriangle, color: 'var(--color-expired)', bg: 'var(--color-expired-bg)', label: 'Expired' },
  revoked: { icon: XCircle,       color: 'var(--color-revoked)', bg: 'var(--color-revoked-bg)', label: 'Revoked' },
  forged:  { icon: ShieldAlert,   color: 'var(--color-revoked)', bg: '#fff5f5',                 label: 'Signature Invalid' },
}

function Section({ title, icon: Icon, children }) {
  return (
    <div style={{ marginBottom: 20 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 10,
                    color: 'var(--color-text-muted)', fontSize: 12, fontWeight: 600,
                    textTransform: 'uppercase', letterSpacing: '0.06em' }}>
        <Icon size={13} />
        {title}
      </div>
      {children}
    </div>
  )
}

function Field({ label, value }) {
  return (
    <div style={{ marginBottom: 6 }}>
      <span style={{ color: 'var(--color-text-muted)', fontSize: 12 }}>{label}: </span>
      <span style={{ fontSize: 13 }}>{value}</span>
    </div>
  )
}

function formatDate(iso) {
  if (!iso) return '—'
  return new Date(iso).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
}

function CheckRow({ loading, loadingText, icon: Icon, iconColor, bg, borderColor, left, right }) {
  if (loading) {
    return (
      <div style={{
        padding: '12px 20px', borderBottom: '1px solid var(--color-border)',
        display: 'flex', alignItems: 'center', gap: 10,
        background: 'var(--color-bg)', color: 'var(--color-text-muted)', fontSize: 13,
      }}>
        <Loader size={15} style={{ animation: 'spin 1s linear infinite', flexShrink: 0 }} />
        {loadingText}
      </div>
    )
  }
  return (
    <div style={{
      padding: '12px 20px', borderBottom: `1px solid ${borderColor}`,
      background: bg, display: 'flex', alignItems: 'flex-start',
      justifyContent: 'space-between', gap: 16, flexWrap: 'wrap',
    }}>
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10 }}>
        <Icon size={20} color={iconColor} style={{ flexShrink: 0, marginTop: 1 }} />
        <div>{left}</div>
      </div>
      {right && <div style={{ fontSize: 11, color: 'var(--color-text-muted)', textAlign: 'right', lineHeight: 1.8 }}>{right}</div>}
    </div>
  )
}

function SignatureBanner({ permit, onResult }) {
  const [state, setState] = useState({ loading: true })

  useEffect(() => {
    setState({ loading: true })
    verifySignature(permit).then(result => {
      setState({ loading: false, ...result })
      onResult(result)
    })
  }, [permit.permitId])

  if (state.loading) {
    return <CheckRow loading loadingText="Verifying issuer signature…" />
  }

  const { valid, issuer } = state
  return (
    <>
      <CheckRow
        icon={valid ? BadgeCheck : ShieldAlert}
        iconColor={valid ? 'var(--color-valid)' : 'var(--color-revoked)'}
        bg={valid ? '#f0fdf4' : '#fff5f5'}
        borderColor={valid ? 'var(--color-valid)' : 'var(--color-revoked)'}
        left={
          <>
            <div style={{ fontWeight: 700, fontSize: 13, color: valid ? 'var(--color-valid)' : 'var(--color-revoked)', marginBottom: 2 }}>
              {valid ? 'Issuer signature verified' : 'Issuer signature invalid — permit may be forged'}
            </div>
            {issuer ? (
              <div style={{ fontSize: 13, color: 'var(--color-text)' }}>
                Issued by <strong>{issuer.name}</strong>
                {' '}
                <span style={{ background: valid ? 'var(--color-valid)' : 'var(--color-revoked)', color: '#fff',
                               fontSize: 11, fontWeight: 600, padding: '1px 7px', borderRadius: 20 }}>
                  {issuer.country}
                </span>
              </div>
            ) : (
              <div style={{ fontSize: 13, color: 'var(--color-revoked)' }}>Issuing authority not recognised</div>
            )}
          </>
        }
        right={issuer && (
          <>
            <div><strong>kid:</strong> {state.kid}</div>
            <div><strong>alg:</strong> {state.algorithm}</div>
          </>
        )}
      />
      <details style={{ padding: '8px 20px', borderBottom: '1px solid var(--color-border)',
                         background: 'var(--color-bg)', fontSize: 12.5, color: 'var(--color-text-muted)' }}>
        <summary style={{ cursor: 'pointer', userSelect: 'none' }}>What does this signature cover?</summary>
        <div style={{ marginTop: 8, display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
          <div>
            <div style={{ fontWeight: 700, color: 'var(--color-valid)', marginBottom: 3 }}>Covered</div>
            <ul style={{ margin: 0, paddingLeft: 16 }}>
              <li>permit number, version, application id</li>
              <li>issued / valid-from / valid-until dates</li>
              <li>granted datasets — data holder, name, url, dataset/catalogue id, distributions</li>
              <li>SPE operator (with its type nested inside)</li>
              <li>issuer key id</li>
            </ul>
          </div>
          <div>
            <div style={{ fontWeight: 700, color: 'var(--color-expired)', marginBottom: 3 }}>Not covered</div>
            <ul style={{ margin: 0, paddingLeft: 16 }}>
              <li>status, revocation reason/date — checked live against the register below instead</li>
              <li>authorised persons</li>
              <li>fees, payment terms — PDF only</li>
            </ul>
          </div>
        </div>
      </details>
    </>
  )
}

function RegistryBanner({ permit, onResult }) {
  const [state, setState] = useState({ loading: true })

  useEffect(() => {
    setState({ loading: true })
    checkRegistryStatus(permit).then(result => {
      setState({ loading: false, ...result })
      onResult(result)
    })
  }, [permit.permitId, permit.version])

  if (state.loading) {
    return <CheckRow loading loadingText="Checking public register…" />
  }

  if (!state.reachable) {
    return (
      <CheckRow
        icon={WifiOff}
        iconColor="var(--color-text-muted)"
        bg="var(--color-bg)"
        borderColor="var(--color-border)"
        left={
          <div style={{ fontWeight: 700, fontSize: 13, color: 'var(--color-text)', marginBottom: 2 }}>
            Public register unreachable — showing offline status only
          </div>
        }
      />
    )
  }

  if (!state.found) {
    return (
      <CheckRow
        icon={HelpCircle}
        iconColor="var(--color-expired)"
        bg="var(--color-expired-bg)"
        borderColor="var(--color-expired)"
        left={
          <div style={{ fontWeight: 700, fontSize: 13, color: 'var(--color-expired)', marginBottom: 2 }}>
            Not found in the public register — may not be published yet
          </div>
        }
      />
    )
  }

  return (
    <CheckRow
      icon={state.isLatest ? History : AlertTriangle}
      iconColor={state.isLatest ? 'var(--color-valid)' : 'var(--color-expired)'}
      bg={state.isLatest ? '#f0fdf4' : 'var(--color-expired-bg)'}
      borderColor={state.isLatest ? 'var(--color-valid)' : 'var(--color-expired)'}
      left={
        <div style={{ fontWeight: 700, fontSize: 13, color: state.isLatest ? 'var(--color-valid)' : 'var(--color-expired)' }}>
          {state.isLatest
            ? 'Current version — live-confirmed against the public register'
            : `Superseded — version ${state.currentVersion} is now current`}
        </div>
      }
    />
  )
}

function SourceBadge({ source }) {
  if (!source) return null
  const isFile = source.type === 'file'
  const Icon = isFile ? FolderOpen : Globe
  const label = isFile ? `Uploaded: ${source.filename}` : 'HDAB Registry'
  return (
    <div style={{
      display: 'inline-flex', alignItems: 'center', gap: 5,
      padding: '3px 10px', borderRadius: 20, fontSize: 11, fontWeight: 600,
      background: isFile ? '#f0f4ff' : '#f0fdf4',
      color: isFile ? '#3b4ec8' : '#0e7a57',
      border: `1px solid ${isFile ? '#c7d2fe' : '#a7f3d0'}`,
    }}>
      <Icon size={11} />
      {label}
    </div>
  )
}

export default function PermitCard({ permit, source, onRegistryResult }) {
  const [sigValid, setSigValid] = useState(null)
  const [registryResult, setRegistryResult] = useState(null)

  function handleRegistryResult(result) {
    setRegistryResult(result)
    onRegistryResult?.(result)
  }

  const derived = deriveStatus(permit)
  // Revocation now prefers the live public-register result (when reachable
  // and the permit was found there) over the local REVOCATION_REGISTRY
  // fallback — deriveStatus() itself stays local/sync since it's also used for
  // quick list-view status icons elsewhere, where a network round-trip per
  // row isn't appropriate.
  const liveRevoked = registryResult?.reachable && registryResult?.found && registryResult.revoked
  const isRevoked = liveRevoked || derived === 'revoked'
  const revInfo = liveRevoked
    ? { revokedAt: registryResult.revocationAt, reason: registryResult.revocationReason }
    : (derived === 'revoked' ? getRevocationInfo(permit.permitId) : null)
  const effectiveStatus = sigValid === false ? 'forged' : isRevoked ? 'revoked' : derived
  const cfg = STATUS_CONFIG[effectiveStatus] || STATUS_CONFIG.expired
  const StatusIcon = cfg.icon

  return (
    <div style={{
      background: 'var(--color-surface)',
      border: `2px solid ${cfg.color}`,
      borderRadius: 'var(--radius)',
      overflow: 'hidden',
      boxShadow: 'var(--shadow-md)',
    }}>
      <SignatureBanner permit={permit} onResult={r => setSigValid(r.valid)} />
      <RegistryBanner permit={permit} onResult={handleRegistryResult} />

      <div style={{
        background: cfg.bg,
        borderBottom: `1px solid ${cfg.color}44`,
        padding: '14px 20px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 12,
        flexWrap: 'wrap',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <StatusIcon size={22} color={cfg.color} />
          <div>
            <div style={{ fontWeight: 700, fontSize: 16, color: cfg.color }}>{cfg.label}</div>
            <div style={{ fontFamily: 'monospace', fontSize: 13, color: 'var(--color-text-muted)' }}>
              {permit.permitId}
            </div>
          </div>
        </div>
        <div style={{ textAlign: 'right', fontSize: 12, color: 'var(--color-text-muted)' }}>
          {source && <div style={{ marginBottom: 6 }}><SourceBadge source={source} /></div>}
          <div>Valid from: {formatDate(permit.validFrom)}</div>
          <div>Valid until: {formatDate(permit.validUntil)}</div>
          {revInfo && (
            <div style={{ color: cfg.color, fontWeight: 600 }}>Revoked: {formatDate(revInfo.revokedAt)}</div>
          )}
        </div>
      </div>

      <div style={{ padding: '20px', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0 32px' }}>
        <Section title="Permit" icon={FileText}>
          <Field label="Permit number" value={permit.permitNumber} />
          <Field label="Version"       value={permit.version} />
          <Field label="Application"   value={permit.applicationId} />
        </Section>

        {revInfo && (
          <Section title="Revocation" icon={AlertTriangle}>
            <Field label="Revoked"  value={formatDate(revInfo.revokedAt)} />
            <Field label="Reason"   value={revInfo.reason} />
          </Section>
        )}
      </div>

      <div style={{ padding: '0 20px 20px' }}>
        <Section title="Granted Datasets" icon={Building2}>
          {permit.grantedDatasets.map(group => (
            <div key={group.dataHolderName} style={{ marginBottom: 10 }}>
              <div style={{ fontWeight: 600, fontSize: 13, marginBottom: 3 }}>{group.dataHolderName}</div>
              {group.datasets.map(ds => (
                <div key={ds.name} style={{ fontSize: 13, color: 'var(--color-text)', paddingLeft: 10, marginBottom: 4 }}>
                  <div>{ds.url ? <a href={ds.url} target="_blank" rel="noreferrer">{ds.name}</a> : ds.name}</div>
                  {(ds.datasetId || ds.catalogId || ds.distributions?.length > 0) && (
                    <div style={{ fontSize: 11, color: 'var(--color-text-muted)', fontFamily: 'monospace' }}>
                      {ds.datasetId && <div>dataset: {ds.datasetId}</div>}
                      {ds.catalogId && <div>catalogue: {ds.catalogId}</div>}
                      {ds.distributions?.map(d => (
                        <div key={d.distributionId}>distribution: {d.title || d.distributionId}</div>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          ))}
        </Section>

        {permit.speOperator && (
          <Section title="SPE Operator" icon={Shield}>
            <Field label="Operator" value={permit.speOperator.name} />
            {permit.speOperator.providerName && (
              <Field label="Provider" value={permit.speOperator.providerName} />
            )}
            {permit.speOperator.type && (
              <Field label="Type" value={permit.speOperator.type.name} />
            )}
          </Section>
        )}
      </div>
    </div>
  )
}
