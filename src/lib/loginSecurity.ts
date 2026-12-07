// Server-only admin login lockout and sign-in audit helpers (uses service role; never import from client code).
import { supabaseAdmin } from '@/lib/supabase/admin'

export function normalizeLoginUsername(identifier: string): string {
  return identifier
    .trim()
    .toLowerCase()
    .replace(/@technocycle\.ph$/i, '')
    .replace(/\s+/g, '.')
    .slice(0, 64)
}

export async function isLoginLocked(username: string): Promise<boolean> {
  if (!username) return false
  const { data, error } = await supabaseAdmin.rpc('check_admin_login_lock', { p_username: username })
  if (error) {
    console.error('check_admin_login_lock failed:', error.message)
    return false
  }
  return Boolean(data)
}

export async function recordLoginFailure(username: string): Promise<{ locked: boolean; triesLeft: number }> {
  if (!username) return { locked: false, triesLeft: 5 }
  const { data, error } = await supabaseAdmin.rpc('record_admin_login_failure', { p_username: username })
  if (error || !data || typeof data !== 'object' || Array.isArray(data)) {
    console.error('record_admin_login_failure failed:', error?.message)
    return { locked: false, triesLeft: 5 }
  }
  const row = data as { locked?: boolean; tries_left?: number }
  return {
    locked: Boolean(row.locked),
    triesLeft: typeof row.tries_left === 'number' ? row.tries_left : 5,
  }
}

export async function clearLoginAttempts(username: string): Promise<void> {
  if (!username) return
  const { error } = await supabaseAdmin.rpc('clear_admin_login_attempts', { p_username: username })
  if (error) {
    console.error('clear_admin_login_attempts failed:', error.message)
  }
}

export async function recordLoginAudit(params: {
  actorId: string | null
  action: 'sign_in' | 'sign_in_failed' | 'sign_in_blocked'
  description: string
}): Promise<void> {
  try {
    const { error } = await supabaseAdmin.from('activity_logs').insert({
      actor_id: params.actorId,
      action_type: params.action,
      target_category: 'sign_in',
      description: params.description,
    })
    if (error) {
      console.error('recordLoginAudit failed:', error.message)
    }
  } catch (err) {
    console.error('recordLoginAudit exception:', err)
  }
}
