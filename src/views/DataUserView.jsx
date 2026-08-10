import React, { useEffect, useRef, useState } from 'react'
import { User, Eye, RefreshCw, FileText, Upload, XCircle, X } from 'lucide-react'
import PermitLookup from '../components/PermitLookup.jsx'
import PermitCard from '../components/PermitCard.jsx'
import { extractPermitJsonFromPdf } from '../lib/pdfAttachment.js'

export default function DataUserView() {
  const [permit, setPermit] = useState(null)
  const [source, setSource] = useState(null)
  const [showJson, setShowJson] = useState(false)
  const [showPdf, setShowPdf] = useState(false)
  const [validationNonce, setValidationNonce] = useState(0)
  const [pdfUrl, setPdfUrl] = useState(null)
  const [uploadError, setUploadError] = useState(null)
  const [isDragging, setIsDragging] = useState(false)
  const fileInputRef = useRef(null)

  function handleResult(permit, src) {
    setPermit(permit)
    setSource(src)
    setShowJson(false)
    setShowPdf(false)
  }

  async function processFile(file) {
    if (!file) return
    setUploadError(null)
    const isPdf = file.name.toLowerCase().endsWith('.pdf')
    try {
      const parsed = isPdf
        ? await extractPermitJsonFromPdf(await file.arrayBuffer())
        : JSON.parse(await file.text())
      if (!parsed.permitId) throw new Error('Missing permitId field')
      handleResult(parsed, { type: 'file', filename: file.name, pdfFile: isPdf ? file : null })
    } catch (err) {
      setUploadError(isPdf
        ? (err?.message || 'Could not read the digital permit embedded in this PDF.')
        : 'Could not parse permit file. Expected a JSON file with a permitId field.')
    }
  }

  function handleFileChange(e) {
    processFile(e.target.files?.[0])
    e.target.value = ''
  }

  function handleDrop(e) {
    e.preventDefault()
    setIsDragging(false)
    processFile(e.dataTransfer.files?.[0])
  }

  useEffect(() => {
    if (!source?.pdfFile) {
      setPdfUrl(null)
      return
    }
    const url = URL.createObjectURL(source.pdfFile)
    setPdfUrl(url)
    return () => URL.revokeObjectURL(url)
  }, [source])

  return (
    <div>
      <div style={{ marginBottom: 28 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12, marginBottom: 6 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <User size={20} color="var(--color-user)" />
            <h2 style={{ fontSize: 20, fontWeight: 700 }}>Data User — My Permit</h2>
          </div>
          <button
            onClick={() => fileInputRef.current?.click()}
            style={{
              display: 'flex', alignItems: 'center', gap: 6,
              padding: '8px 14px', borderRadius: 8,
              border: '1.5px solid var(--color-user)',
              background: '#f5f3ff',
              color: 'var(--color-user)',
              fontSize: 13, fontWeight: 600,
              transition: 'background 0.15s',
            }}
            onMouseEnter={e => e.currentTarget.style.background = '#ede9fe'}
            onMouseLeave={e => e.currentTarget.style.background = '#f5f3ff'}
          >
            <Upload size={14} />
            Upload permit
          </button>
          <input ref={fileInputRef} type="file" accept=".json,.pdf" style={{ display: 'none' }} onChange={handleFileChange} />
        </div>
        <p style={{ color: 'var(--color-text-muted)', maxWidth: 580 }}>
          View your EHDB permit details, check its current status, and inspect the
          underlying signed JSON when presenting to data holders or SPE operators.
        </p>
        {uploadError && (
          <div style={{
            marginTop: 10, display: 'flex', alignItems: 'center', gap: 8,
            padding: '8px 12px', borderRadius: 8,
            background: 'var(--color-revoked-bg)', border: '1px solid var(--color-revoked)',
            fontSize: 13, color: 'var(--color-revoked)',
          }}>
            <XCircle size={14} style={{ flexShrink: 0 }} />
            {uploadError}
            <button onClick={() => setUploadError(null)} style={{ marginLeft: 'auto', color: 'inherit', opacity: 0.7 }}>
              <X size={13} />
            </button>
          </div>
        )}
      </div>

      {/* Enter your permit ID panel — hidden in favour of the upload button
          above, kept here for possible future use.
      <div style={{ background: 'var(--color-surface)', borderRadius: 'var(--radius)',
                    border: '1px solid var(--color-border)', padding: 20, marginBottom: 24,
                    boxShadow: 'var(--shadow)' }}>
        <div style={{ fontWeight: 600, marginBottom: 12 }}>Enter your permit ID</div>
        <PermitLookup onResult={handleResult} placeholder="Your permit ID (e.g. DP-NL-2025-0142)…" />
      </div>
      */}

      {!permit && (
        <div
          onClick={() => fileInputRef.current?.click()}
          onDragOver={e => { e.preventDefault(); setIsDragging(true) }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
          style={{
            display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
            gap: 10, padding: '48px 20px', textAlign: 'center', cursor: 'pointer',
            borderRadius: 'var(--radius)', border: `1.5px dashed ${isDragging ? 'var(--color-user)' : 'var(--color-border)'}`,
            background: isDragging ? '#f5f3ff' : 'var(--color-surface)',
            transition: 'background 0.15s, border-color 0.15s',
          }}
        >
          <Upload size={28} color={isDragging ? 'var(--color-user)' : 'var(--color-text-muted)'} />
          <div style={{ fontWeight: 600, fontSize: 15 }}>Drop your permit here</div>
          <div style={{ fontSize: 13, color: 'var(--color-text-muted)' }}>
            PDF or JSON — or <span style={{ color: 'var(--color-user)', fontWeight: 600 }}>click to browse</span>
          </div>
        </div>
      )}

      {permit && (
        <>
          <div style={{ display: 'flex', gap: 10, marginBottom: 16 }}>
            <ActionButton
              icon={RefreshCw}
              label="Revalidate"
              onClick={() => setValidationNonce(n => n + 1)}
            />
            {pdfUrl && (
              <ActionButton
                icon={FileText}
                label={showPdf ? 'Hide PDF' : 'Preview PDF'}
                onClick={() => setShowPdf(v => !v)}
              />
            )}
            <ActionButton
              icon={Eye}
              label={showJson ? 'Hide JSON' : 'View JSON'}
              onClick={() => setShowJson(v => !v)}
            />
          </div>
          {showJson && (
            <pre style={{
              background: 'var(--color-surface)', border: '1px solid var(--color-border)',
              borderRadius: 'var(--radius)', padding: 16, marginBottom: 16,
              fontSize: 12, fontFamily: 'monospace', overflowX: 'auto',
            }}>
              {JSON.stringify(permit, null, 2)}
            </pre>
          )}
          {showPdf && pdfUrl && (
            <iframe
              src={pdfUrl}
              title="Permit PDF preview"
              style={{
                width: '100%', height: 720, marginBottom: 16,
                border: '1px solid var(--color-border)', borderRadius: 'var(--radius)',
              }}
            />
          )}
          <PermitCard key={validationNonce} permit={permit} source={source} />
        </>
      )}
    </div>
  )
}

function ActionButton({ icon: Icon, label, onClick }) {
  return (
    <button
      onClick={onClick}
      style={{
        display: 'flex', alignItems: 'center', gap: 6,
        padding: '8px 14px', borderRadius: 7,
        border: '1.5px solid var(--color-border)',
        background: 'var(--color-surface)',
        fontSize: 13, fontWeight: 600, color: 'var(--color-text)',
        transition: 'background 0.15s',
      }}
      onMouseEnter={e => e.currentTarget.style.background = 'var(--color-bg)'}
      onMouseLeave={e => e.currentTarget.style.background = 'var(--color-surface)'}
    >
      <Icon size={14} />
      {label}
    </button>
  )
}
