// Pages the CEO lends through Temporary access (e.g. /coordinator/tickets) are only open while the grant is active.
// Checked on the server: hiding the menu item is not enough, the address works without it (CEO ID-109).
import { redirect } from 'next/navigation'
import { getPersistentOverrides } from '@/app/actions/system-overrides'
import type { RoleKey } from '@/lib/overrides'

export async function requireLentPage(role: RoleKey, moduleId: string) {
  const { overrides } = await getPersistentOverrides() // on error the lists are empty, so this fails closed
  if (!overrides[role]?.includes(moduleId)) redirect(`/${role}`)
}
