import React, { useRef, useState } from 'react'
import { Upload } from 'lucide-react'
import { extractPermitJsonFromPdf } from '../lib/pdfAttachment.js'

// Verification only ever happens against a real permit — a JSON file or an
// open-daams issued PDF (with the signed document attached) — never a
// locally fabricated one. There's no other source of a permit to check.
export default function PermitLookup({ onResult }) {
  const [error, setError] = useState(null)
  const fileInputRef = useRef(null)

  async function handleFileChange(e) {
    const file = e.target.files?.[0]
    if (!file) return
    setError(null)
    const isPdf = file.name.toLowerCase().endsWith('.pdf')
    try {
      const permit = isPdf
        ? await extractPermitJsonFromPdf(await file.arrayBuffer())
        : JSON.parse(await file.text())
      if (!permit.permitId) throw new Error('Missing permitId field')
      onResult(permit, { type: 'file', filename: file.name, pdfFile: isPdf ? file : null })
    } catch (err) {
      setError(isPdf
        ? (err?.message || 'Could not read the digital permit embedded in this PDF.')
        : 'Could not parse permit file. Expected a JSON file with a permitId field.')
      onResult(null, null)
    }
    // Reset so the same file can be re-selected
    e.target.value = ''
  }

  return (
    <div>
      <button
        type="button"
        onClick={() => fileInputRef.current?.click()}
        style={{
          border: '1.5px solid var(--color-border)',
          background: 'var(--color-surface)',
          color: 'var(--color-text)',
          padding: '10px 18px',
          borderRadius: 8,
          fontSize: 14,
          fontWeight: 600,
          display: 'flex',
          alignItems: 'center',
          gap: 6,
          transition: 'background 0.15s',
        }}
        onMouseEnter={e => e.currentTarget.style.background = 'var(--color-bg)'}
        onMouseLeave={e => e.currentTarget.style.background = 'var(--color-surface)'}
      >
        <Upload size={15} />
        Upload permit (JSON or PDF)
      </button>
      <input
        ref={fileInputRef}
        type="file"
        accept=".json,.pdf"
        style={{ display: 'none' }}
        onChange={handleFileChange}
      />

      {error && (
        <p style={{ marginTop: 10, color: 'var(--color-revoked)', fontSize: 13 }}>{error}</p>
      )}
    </div>
  )
}
