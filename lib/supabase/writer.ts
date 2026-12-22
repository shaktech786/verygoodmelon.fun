import { createClient } from '@supabase/supabase-js'
import type { Database } from '@/types/database'

/**
 * The server's own client, for the only writes the database accepts. The browser's key cannot
 * write, so a route's checks cannot be skipped. Null when the server key is missing. Server only.
 */
export function createWriter() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !key) return null
  return createClient<Database>(url, key, { auth: { persistSession: false, autoRefreshToken: false } })
}
