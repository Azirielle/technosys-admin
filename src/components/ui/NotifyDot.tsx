// NotifyDot: a small red dot in the top-right corner that says "something here needs you".
// ON while work is waiting, OFF once it is done (read-only things count as done once opened).
import type { ReactNode } from 'react'
import { cx } from './cx'

/**
 * Wrap the thing that needs action: <NotifyDot show={n > 0} label="Leaves waiting for you"><Calendar /></NotifyDot>.
 * Without children it is only the dot: put it inside an element that has `relative`.
 */
export function NotifyDot({
  show = true,
  label,
  className,
  children,
}: {
  show?: boolean
  /** What is waiting, in plain words (read by screen readers) */
  label: string
  className?: string
  children?: ReactNode
}) {
  const dot = show ? (
    <span
      role="img"
      aria-label={label}
      title={label}
      className="pointer-events-none absolute -top-1 -right-1 size-2 rounded-pill bg-danger-solid ring-2 ring-surface"
    />
  ) : null
  if (children === undefined) return dot
  return (
    <span className={cx('relative inline-flex', className)}>
      {children}
      {dot}
    </span>
  )
}
