import { useEffect, useState, useCallback } from 'react'
import { loadStudio, saveStudio, seedStudio, mergeSeed } from '../../../lib/biStudio'

// State Analytics Studio dipakai bersama oleh semua layar Studio dan disimpan di
// localStorage (prototype). Perubahan di satu layar langsung terbaca layar lain.
const EVT = 'esthink-bi-studio-change'
let cache = null
const get = () => { if (!cache) cache = mergeSeed(loadStudio()) || seedStudio(); return cache }

export function useStudio() {
  const [state, setState] = useState(get)
  useEffect(() => {
    const h = () => setState(get())
    window.addEventListener(EVT, h)
    return () => window.removeEventListener(EVT, h)
  }, [])
  const update = useCallback(fn => {
    cache = typeof fn === 'function' ? fn(get()) : fn
    saveStudio(cache)
    window.dispatchEvent(new Event(EVT))
  }, [])
  const reset = useCallback(() => { cache = seedStudio(); saveStudio(cache); window.dispatchEvent(new Event(EVT)) }, [])
  return [state, update, reset]
}

export const DEFAULT_RANGE = { from: '2026-11-01', to: '2026-11-25' }
