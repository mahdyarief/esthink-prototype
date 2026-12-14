import { createClient } from '@supabase/supabase-js'
import { mockClient } from './mockClient'

const url = import.meta.env.VITE_SUPABASE_URL
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY
// Local preview only: VITE_USE_MOCK=1 serves in-memory dummy data (no backend).
const useMock = import.meta.env.VITE_USE_MOCK === '1'

let client
if (useMock) {
  console.info('[Supabase] MOCK MODE — memakai data dummy lokal (VITE_USE_MOCK=1). Tidak untuk produksi.')
  client = mockClient
} else {
  if (!url || !anonKey) {
    console.error(
      '[Supabase] Missing VITE_SUPABASE_URL or VITE_SUPABASE_ANON_KEY. ' +
      'Copy .env.example to .env.local and fill in your project credentials.'
    )
  }
  client = createClient(url ?? '', anonKey ?? '', { auth: { persistSession: false } })
}

export const supabase = client
export const isSupabaseConfigured = Boolean(url && anonKey) || useMock
