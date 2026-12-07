// useOverlay: shared behaviour for Modal and Drawer (close on Escape, stop the page scrolling behind).
'use client'
import { useEffect, useRef, useState, type MouseEvent } from 'react'

// Open overlays, newest last: Escape closes only the top one (a map window over the job form, not both)
const openOverlays: object[] = []

/** Returns true once the page is in the browser, so overlays can be put in document.body. */
export function useOverlay(isOpen: boolean, onClose: () => void) {
  const [mounted, setMounted] = useState(false)
  const close = useRef(onClose)

  useEffect(() => {
    setMounted(true)
  }, [])

  useEffect(() => {
    close.current = onClose
  }, [onClose])

  useEffect(() => {
    if (!isOpen) return
    const me = {}
    openOverlays.push(me)
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && openOverlays[openOverlays.length - 1] === me) close.current()
    }
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('keydown', onKey)
      openOverlays.splice(openOverlays.indexOf(me), 1)
      document.body.style.overflow = previousOverflow
    }
  }, [isOpen])

  return mounted
}

/** Backdrop props: close only when the press both starts and ends on the backdrop. A press that starts inside the
 *  window and ends outside (the window shrank mid-click, e.g. a name list closing, or a drag) must not close it. */
export function backdropClose(onClose: () => void) {
  return {
    onMouseDown: (e: MouseEvent<HTMLElement>) => {
      e.currentTarget.dataset.pressed = String(e.target === e.currentTarget)
    },
    onClick: (e: MouseEvent<HTMLElement>) => {
      if (e.target === e.currentTarget && e.currentTarget.dataset.pressed === 'true') onClose()
    },
  }
}
