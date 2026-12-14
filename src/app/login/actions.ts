'use server'

import { timingSafeEqual } from 'node:crypto'
import { cookies } from 'next/headers'
import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import {
  clearLoginAttempts,
  isLoginLocked,
  normalizeLoginUsername,
  recordLoginAudit,
  recordLoginFailure,
} from '@/lib/loginSecurity'
import type { LoginMessageKey } from './messages'

// Each person signs in with a username; the login email is <username>@technocycle.ph.
// (Demo accounts: ceo / ceo, hr / hr, coordinator / coordinator.)
const DOMAIN = 'technocycle.ph'

function fail(key: LoginMessageKey): never {
  return redirect(`/login?message=${key}`)
}

const HOME_BY_ROLE: Record<string, string> = {
  ceo: '/ceo',
  hr: '/hr',
  coordinator: '/coordinator',
  technician: '/technician',
  helper: '/technician',
}

export async function login(formData: FormData) {
  const cookieStore = await cookies()
  const cookieCsrf = cookieStore.get('csrf_token')?.value || ''
  const formCsrf = String(formData.get('csrf_token') || '')
  if (cookieCsrf && formCsrf) {
    const a = Buffer.from(cookieCsrf)
    const b = Buffer.from(formCsrf)
    if (a.length !== b.length || !timingSafeEqual(a, b)) {
      return fail('invalid_credentials')
    }
  }

  const identifier = String(formData.get('username') || formData.get('email') || '').trim().toLowerCase()
  const password = String(formData.get('password') || '')

  if (!identifier || !password) {
    return fail('missing_credentials')
  }

  const normalizedUser = normalizeLoginUsername(identifier)
  if (await isLoginLocked(normalizedUser)) {
    await recordLoginAudit({
      actorId: null,
      action: 'sign_in_blocked',
      description: `Sign-in blocked (locked out) for ${normalizedUser}`,
    })
    return fail('locked_out')
  }

  const email = identifier.includes('@') ? identifier : `${identifier.replace(/\s+/g, '.')}@${DOMAIN}`
  const supabase = await createClient()

  const { data, error } = await supabase.auth.signInWithPassword({ email, password })
  if (error || !data.user) {
    const { locked, triesLeft } = await recordLoginFailure(normalizedUser)
    await recordLoginAudit({
      actorId: null,
      action: 'sign_in_failed',
      description: `Wrong password for ${normalizedUser}`,
    })
    if (locked) return fail('locked_out')
    if (triesLeft === 2) return fail('wrong_2_left')
    if (triesLeft === 1) return fail('wrong_1_left')
    return fail('invalid_credentials')
  }

  const { data: profile } = await supabase.from('profiles').select('role, lifecycle_status').eq('id', data.user.id).single()
  if (!profile || !['active', 'on_leave'].includes(profile.lifecycle_status)) {
    await supabase.auth.signOut()
    return fail('inactive_account')
  }

  await clearLoginAttempts(normalizedUser)
  await recordLoginAudit({
    actorId: data.user.id,
    action: 'sign_in',
    description: `Signed in to admin dashboard (${normalizedUser})`,
  })

  const home = HOME_BY_ROLE[profile.role] || '/technician'

  // The proxy reads these to send each role to its own dashboard.
  await supabase.auth.updateUser({ data: { role: profile.role, default_dashboard_route: home } })

  return redirect(home)
}
