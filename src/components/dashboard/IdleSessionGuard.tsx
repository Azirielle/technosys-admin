// IdleSessionGuard: warns after 28 minutes without activity and signs out at 30 minutes.
'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { Clock } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { Button, Modal } from '@/components/ui'

const IDLE_WARN_MS = 28 * 60 * 1000
const IDLE_LOGOUT_MS = 30 * 60 * 1000
const CHECK_EVERY_MS = 10_000
const ACTIVITY_EVENTS = ['mousemove', 'mousedown', 'keydown', 'touchstart', 'scroll'] as const
// Shared by every open tab, so working in one tab keeps the others signed in.
const LAST_ACTIVITY_KEY = 'ts-last-activity'

function markActive(at: number) {
  try { localStorage.setItem(LAST_ACTIVITY_KEY, String(at)) } catch {}
}

function sharedLastActivity(): number {
  try { return Number(localStorage.getItem(LAST_ACTIVITY_KEY)) || 0 } catch { return 0 }
}

export function IdleSessionGuard() {
  const [warnOpen, setWarnOpen] = useState(false)
  const [signingOut, setSigningOut] = useState(false)
  const lastActivityRef = useRef<number>(0)
  const warnOpenRef = useRef(false)
  const signingOutRef = useRef(false)

  const signOutNow = useCallback(async () => {
    if (signingOutRef.current) return
    signingOutRef.current = true
    setSigningOut(true)
    try {
      await createClient().auth.signOut()
    } finally {
      // replace, not push: Back must not bring the signed-out admin's page back from browser memory
      window.location.replace('/login')
    }
  }, [])

  const staySignedIn = useCallback(() => {
    lastActivityRef.current = Date.now()
    markActive(lastActivityRef.current)
    warnOpenRef.current = false
    setWarnOpen(false)
  }, [])

  useEffect(() => {
    lastActivityRef.current = Date.now()
    markActive(lastActivityRef.current)

    const bump = () => {
      if (!warnOpenRef.current && !signingOutRef.current) {
        const now = Date.now()
        // write at most every 5 s; mousemove fires constantly
        if (now - lastActivityRef.current > 5000) markActive(now)
        lastActivityRef.current = now
      }
    }

    const evaluate = () => {
      if (signingOutRef.current) return
      const last = Math.max(lastActivityRef.current, sharedLastActivity())
      if (warnOpenRef.current && last > lastActivityRef.current) {
        // another tab was used or chose Stay signed in
        lastActivityRef.current = last
        warnOpenRef.current = false
        setWarnOpen(false)
        return
      }
      const idleMs = Date.now() - last
      if (idleMs >= IDLE_LOGOUT_MS) {
        void signOutNow()
      } else if (idleMs >= IDLE_WARN_MS && !warnOpenRef.current) {
        warnOpenRef.current = true
        setWarnOpen(true)
      }
    }

    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') evaluate()
    }

    for (const evt of ACTIVITY_EVENTS) {
      window.addEventListener(evt, bump, { passive: true })
    }
    document.addEventListener('visibilitychange', onVisibilityChange)
    const timer = window.setInterval(evaluate, CHECK_EVERY_MS)

    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisibilityChange)
      for (const evt of ACTIVITY_EVENTS) {
        window.removeEventListener(evt, bump)
      }
    }
  }, [signOutNow])

  return (
    <Modal
      isOpen={warnOpen}
      onClose={staySignedIn}
      title="You'll be signed out in 2 minutes"
      subtitle="No activity was detected for 28 minutes. Stay signed in to keep working."
      icon={Clock}
      iconTone="warning"
      maxWidth="md"
      footer={
        <>
          <Button variant="ghost" onClick={signOutNow} loading={signingOut}>Sign out</Button>
          <Button variant="primary" onClick={staySignedIn} disabled={signingOut}>Stay signed in</Button>
        </>
      }
    >
      {null}
    </Modal>
  )
}
