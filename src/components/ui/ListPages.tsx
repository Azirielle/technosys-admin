// ListPages: a ListCard's rows a few at a time, with back/next under them (overview lists that show everyone).
// Compact on purpose: the full Pagination is too wide for a card in a 3-column overview.
'use client'
import { Children, useState, type ReactNode } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'

const ARROW = 'size-8 rounded-pill flex items-center justify-center text-ink-2 hover:bg-surface-soft hover:text-ink transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-transparent focus-visible:outline-2 focus-visible:outline-focus'

export function ListPages({ pageSize, itemName, children }: { pageSize: number; itemName: string; children: ReactNode }) {
  const rows = Children.toArray(children)
  const pages = Math.ceil(rows.length / pageSize)
  const [page, setPage] = useState(1)
  const now = Math.min(page, pages) // the list can shrink after a refresh
  const first = (now - 1) * pageSize
  return (
    <>
      <ul className="divide-y divide-line border-t border-line pb-1">{rows.slice(first, first + pageSize)}</ul>
      {pages > 1 && (
        <div className="mt-auto flex items-center justify-between gap-2 border-t border-line px-card py-2">
          <p className="text-caption text-ink-2 tabular-nums">
            <span className="font-medium text-ink">{first + 1}–{Math.min(first + pageSize, rows.length)}</span> of {rows.length} {itemName}
          </p>
          <div className="flex items-center gap-1">
            <button type="button" aria-label="Previous page" className={ARROW} disabled={now === 1} onClick={() => setPage(now - 1)}><ChevronLeft className="size-4" aria-hidden /></button>
            <button type="button" aria-label="Next page" className={ARROW} disabled={now === pages} onClick={() => setPage(now + 1)}><ChevronRight className="size-4" aria-hidden /></button>
          </div>
        </div>
      )}
    </>
  )
}
