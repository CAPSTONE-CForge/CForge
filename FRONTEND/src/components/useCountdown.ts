import { useEffect, useState } from 'react'

/** Counts down to zero, one step a second. `start` may be a function, read once on mount. */
export function useCountdown(start: number | (() => number) = 0) {
  const [left, setLeft] = useState(start)
  useEffect(() => {
    if (left <= 0) return
    const t = setTimeout(() => setLeft((n) => n - 1), 1000)
    return () => clearTimeout(t)
  }, [left])
  return [left, setLeft] as const
}
