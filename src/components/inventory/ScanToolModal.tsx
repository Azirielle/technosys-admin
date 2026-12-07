// ScanToolModal: scan a tool unit's QR code via browser BarcodeDetector (or type its tag as fallback).
'use client'

import { useEffect, useRef, useState } from 'react'
import { QrCode } from 'lucide-react'
import { Button, Field, Input, Modal } from '@/components/ui'

type BarcodeResult = { rawValue?: string }
type BrowserBarcodeDetector = {
  detect: (source: HTMLVideoElement) => Promise<BarcodeResult[]>
}
type BarcodeDetectorCtor = {
  new (options?: { formats?: string[] }): BrowserBarcodeDetector
  getSupportedFormats?: () => Promise<string[]>
}

type CameraStatus = 'checking' | 'live' | 'unavailable'

/** Modal that scans a tool QR tag with the webcam (when supported) or accepts manual tag entry. */
export function ScanToolModal({
  isOpen,
  onClose,
  onScanTag,
}: {
  isOpen: boolean
  onClose: () => void
  /** Return an error string to keep the modal open, or undefined when handled. */
  onScanTag: (tag: string) => string | undefined
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const onScanRef = useRef(onScanTag)
  const [camera, setCamera] = useState<CameraStatus>('checking')
  const [cameraNote, setCameraNote] = useState<string | null>(null)
  const [tag, setTag] = useState('')
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    onScanRef.current = onScanTag
  }, [onScanTag])

  useEffect(() => {
    if (!isOpen) return
    let active = true
    let stream: MediaStream | null = null
    let timer: ReturnType<typeof setInterval> | null = null

    async function startScanner() {
      setTag('')
      setError(null)
      const ctor = (globalThis as unknown as { BarcodeDetector?: BarcodeDetectorCtor }).BarcodeDetector
      const hasMedia = typeof navigator !== 'undefined' && Boolean(navigator.mediaDevices?.getUserMedia)

      if (!ctor || !hasMedia) {
        if (!active) return
        setCamera('unavailable')
        setCameraNote("Camera QR scanning isn't supported in this browser. Type the tool ID below.")
        return
      }

      try {
        if (ctor.getSupportedFormats) {
          const formats = await ctor.getSupportedFormats()
          if (!formats.includes('qr_code')) {
            if (!active) return
            setCamera('unavailable')
            setCameraNote("QR scanning isn't supported in this browser. Type the tool ID below.")
            return
          }
        }

        const detector = new ctor({ formats: ['qr_code'] })
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } })
        if (!active) {
          stream.getTracks().forEach((t) => t.stop())
          return
        }
        const video = videoRef.current
        if (video) {
          video.srcObject = stream
          await video.play().catch(() => null)
        }
        setCamera('live')
        setCameraNote(null)

        timer = setInterval(async () => {
          const el = videoRef.current
          if (!active || !el || el.readyState < 2) return
          try {
            const found = await detector.detect(el)
            const raw = found.find((b) => b.rawValue?.trim())?.rawValue?.trim()
            if (!raw || !active) return
            setTag(raw)
            const msg = onScanRef.current(raw)
            if (msg) setError(msg)
          } catch {
            // Keep scanning on transient video frame decode errors
          }
        }, 300)
      } catch {
        if (!active) return
        setCamera('unavailable')
        setCameraNote("Couldn't open the camera. Type the tool ID below instead.")
      }
    }

    startScanner()

    return () => {
      active = false
      if (timer) clearInterval(timer)
      stream?.getTracks().forEach((t) => t.stop())
    }
  }, [isOpen])

  if (!isOpen) return null

  function submit(e: React.FormEvent) {
    e.preventDefault()
    const clean = tag.trim()
    if (!clean) {
      setError('Type or scan a tool ID.')
      return
    }
    const msg = onScanTag(clean)
    if (msg) setError(msg)
  }

  return (
    <Modal
      isOpen
      onClose={onClose}
      icon={QrCode}
      title="Scan tool QR"
      subtitle="Point a tool's QR label at the camera, or type its ID."
      maxWidth="md"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button type="submit" form="scan-tool-form" variant="primary">Open tool</Button>
        </>
      }
    >
      <form id="scan-tool-form" onSubmit={submit} className="flex flex-col gap-stack">
        {camera !== 'unavailable' && (
          <div className="overflow-hidden rounded-control border border-line bg-surface-soft">
            <video ref={videoRef} playsInline muted className="aspect-video w-full object-cover" />
          </div>
        )}
        {cameraNote && <p className="text-caption text-ink-2">{cameraNote}</p>}
        <Field label="Tool ID" htmlFor="scan-tool-id" error={error}>
          <Input
            id="scan-tool-id"
            value={tag}
            onChange={(e) => { setTag(e.target.value); setError(null) }}
            placeholder="TC-DEW-0003"
            className="font-mono uppercase"
            autoFocus={camera === 'unavailable'}
          />
        </Field>
      </form>
    </Modal>
  )
}
