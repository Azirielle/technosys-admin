'use server'

import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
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
  const identifier = String(formData.get('username') || formData.get('email') || '').trim().toLowerCase()
  const password = String(formData.get('password') || '')

  if (!identifier || !password) {
    return fail('missing_credentials')
  }

  const email = identifier.includes('@') ? identifier : `${identifier.replace(/\s+/g, '.')}@${DOMAIN}`
  const supabase = await createClient()

  const { data, error } = await supabase.auth.signInWithPassword({ email, password })
  if (error || !data.user) {
    return fail('invalid_credentials')
  }

  const { data: profile } = await supabase.from('profiles').select('role, lifecycle_status').eq('id', data.user.id).single()
  if (!profile || !['active', 'on_leave'].includes(profile.lifecycle_status)) {
    await supabase.auth.signOut()
    return fail('inactive_account')
  }

  const home = HOME_BY_ROLE[profile.role] || '/technician'

  // The proxy reads these to send each role to its own dashboard.
  await supabase.auth.updateUser({ data: { role: profile.role, default_dashboard_route: home } })

  return redirect(home)
}
