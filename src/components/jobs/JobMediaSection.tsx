// JobMediaSection: before/after job photos and client sign-off for JobDetailDrawer, loaded via signed URLs.
'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { formatDay, formatTime } from '@/lib/format'
import { Badge, Modal, SkeletonText } from '@/components/ui'

type JobPhotoItem = {
  id: string
  kind: 'before' | 'after'
  url: string
  takenAt: string
  takenBy: string | null
}

type JobSignoffItem = {
  clientName: string
  signatureUrl: string
  signedAt: string
  signedBy: string | null
}

type LoadedMedia = {
  jobId: string
  photos: JobPhotoItem[]
  signoff: JobSignoffItem | null
  error: string | null
}

function profileName(rel: { full_name: string } | { full_name: string }[] | null | undefined): string | null {
  if (!rel) return null
  if (Array.isArray(rel)) return rel[0]?.full_name ?? null
  return rel.full_name ?? null
}

/** Loads and renders before/after photos and the client's sign-off for one job. */
export function JobMediaSection({ jobId }: { jobId: string }) {
  const [loaded, setLoaded] = useState<LoadedMedia | null>(null)
  const [preview, setPreview] = useState<JobPhotoItem | null>(null)

  useEffect(() => {
    let cancelled = false
    const supabase = createClient()

    Promise.all([
      supabase
        .from('job_photos')
        .select('id, kind, storage_path, taken_at, profiles(full_name)')
        .eq('job_id', jobId)
        .order('taken_at', { ascending: true }),
      supabase
        .from('job_signoffs')
        .select('client_name, signature_path, signed_at, profiles(full_name)')
        .eq('job_id', jobId)
        .maybeSingle(),
    ]).then(async ([photosRes, signoffRes]) => {
      if (cancelled) return
      if (photosRes.error || signoffRes.error) {
        setLoaded({
          jobId,
          photos: [],
          signoff: null,
          error: photosRes.error?.message ?? signoffRes.error?.message ?? 'Failed to load media.',
        })
        return
      }

      const photoRows = photosRes.data ?? []
      const signoffRow = signoffRes.data
      const paths = [
        ...photoRows.map((p) => p.storage_path),
        ...(signoffRow ? [signoffRow.signature_path] : []),
      ]

      const signedMap = new Map<string, string>()
      if (paths.length > 0) {
        const { data: urls } = await supabase.storage.from('job-photos').createSignedUrls(paths, 300)
        for (const item of urls ?? []) {
          if (item.path && item.signedUrl) signedMap.set(item.path, item.signedUrl)
        }
      }
      if (cancelled) return

      const photos: JobPhotoItem[] = photoRows
        .map((p) => {
          const url = signedMap.get(p.storage_path)
          if (!url) return null
          return {
            id: p.id,
            kind: (p.kind === 'after' ? 'after' : 'before') as 'before' | 'after',
            url,
            takenAt: p.taken_at,
            takenBy: profileName(p.profiles),
          }
        })
        .filter((item): item is JobPhotoItem => item !== null)

      const sigUrl = signoffRow ? signedMap.get(signoffRow.signature_path) : undefined
      const signoff: JobSignoffItem | null =
        signoffRow && sigUrl
          ? {
              clientName: signoffRow.client_name,
              signatureUrl: sigUrl,
              signedAt: signoffRow.signed_at,
              signedBy: profileName(signoffRow.profiles),
            }
          : null

      setLoaded({ jobId, photos, signoff, error: null })
    })

    return () => {
      cancelled = true
    }
  }, [jobId])

  const loading = loaded?.jobId !== jobId
  const photos = !loading ? loaded.photos : []
  const signoff = !loading ? loaded.signoff : null
  const beforePhotos = photos.filter((p) => p.kind === 'before')
  const afterPhotos = photos.filter((p) => p.kind === 'after')

  return (
    <>
      <section>
        <h3 className="mb-2 text-small font-medium text-ink">Photos</h3>
        {loading ? (
          <SkeletonText lines={3} />
        ) : loaded.error ? (
          <p className="text-caption text-danger">{loaded.error}</p>
        ) : photos.length === 0 ? (
          <p className="text-caption text-ink-3">No photos added yet.</p>
        ) : (
          <div className="flex flex-col gap-3">
            <PhotoGroup label="Before" items={beforePhotos} onSelect={setPreview} />
            <PhotoGroup label="After" items={afterPhotos} onSelect={setPreview} />
          </div>
        )}
      </section>

      <section>
        <h3 className="mb-2 text-small font-medium text-ink">Client sign-off</h3>
        {loading ? (
          <SkeletonText lines={2} />
        ) : loaded.error ? (
          <p className="text-caption text-danger">{loaded.error}</p>
        ) : !signoff ? (
          <p className="text-caption text-ink-3">No client sign-off yet.</p>
        ) : (
          <div className="rounded-control border border-line bg-surface-soft p-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={signoff.signatureUrl}
              alt={`Signature of ${signoff.clientName}`}
              className="mb-2 h-24 w-full rounded-control border border-line object-contain"
            />
            <p className="text-small font-medium text-ink">{signoff.clientName}</p>
            <p className="text-caption text-ink-3">
              Signed {formatDay(signoff.signedAt)} at {formatTime(signoff.signedAt)}
              {signoff.signedBy ? ` · recorded by ${signoff.signedBy}` : ''}
            </p>
          </div>
        )}
      </section>

      <Modal
        isOpen={Boolean(preview)}
        onClose={() => setPreview(null)}
        title={preview ? `${preview.kind === 'before' ? 'Before' : 'After'} photo` : ''}
        subtitle={
          preview
            ? `${formatDay(preview.takenAt)} at ${formatTime(preview.takenAt)}${preview.takenBy ? ` · by ${preview.takenBy}` : ''}`
            : undefined
        }
        maxWidth="3xl"
      >
        {preview && (
          /* eslint-disable-next-line @next/next/no-img-element */
          <img
            src={preview.url}
            alt={`${preview.kind} job photo`}
            className="max-h-[70vh] w-full rounded-control object-contain"
          />
        )}
      </Modal>
    </>
  )
}

function PhotoGroup({
  label,
  items,
  onSelect,
}: {
  label: string
  items: JobPhotoItem[]
  onSelect: (item: JobPhotoItem) => void
}) {
  if (items.length === 0) return null
  return (
    <div>
      <div className="mb-1.5 flex items-center gap-2">
        <Badge tone={label === 'Before' ? 'neutral' : 'success'}>{label}</Badge>
        <span className="text-caption text-ink-3">{items.length}</span>
      </div>
      <div className="grid grid-cols-3 gap-2">
        {items.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => onSelect(item)}
            className="group overflow-hidden rounded-control border border-line bg-surface-soft text-left focus:outline-none focus:ring-2 focus:ring-brand"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={item.url}
              alt={`${label} photo taken ${formatTime(item.takenAt)}`}
              className="h-20 w-full object-cover transition-transform group-hover:scale-105"
            />
            <span className="block truncate px-1.5 py-1 text-caption text-ink-3">
              {formatTime(item.takenAt)}
            </span>
          </button>
        ))}
      </div>
    </div>
  )
}
