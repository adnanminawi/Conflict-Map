import { useEffect, useState } from 'react'
import { fetchActiveWars } from '../api/wars'
import type { ActiveWar } from '../types/wars'

const EVERY_MS = 60_000 // a new Major development reaches open pages within a minute

// The wars going on, asked again every minute (for the War Room button and the Major popup)
export function useActiveWars(): ActiveWar[] {
  const [wars, setWars] = useState<ActiveWar[]>([])
  useEffect(() => {
    let alive = true
    const load = () =>
      fetchActiveWars()
        .then((list) => alive && setWars(list))
        .catch(() => {}) // the site works without it: no button, no popup
    load()
    const timer = setInterval(load, EVERY_MS)
    return () => {
      alive = false
      clearInterval(timer)
    }
  }, [])
  return wars
}