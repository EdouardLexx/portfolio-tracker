import { useCallback, useState } from 'react'

const KEY = 'portfolio.goal.v1'

function stored(): number | null {
  try {
    const value = Number(localStorage.getItem(KEY))
    return value > 0 ? value : null
  } catch {
    return null
  }
}

/** The amount aimed at. A preference of this device, like the theme. */
export function useGoal() {
  const [goal, setGoalState] = useState(stored)
  const setGoal = useCallback((value: number | null) => {
    setGoalState(value)
    try {
      if (value) localStorage.setItem(KEY, String(value))
      else localStorage.removeItem(KEY)
    } catch {
      /* the goal just won't survive a reload */
    }
  }, [])
  return { goal, setGoal }
}
