import { createContext, use } from 'react'

export const CloseContext = createContext<() => void>(() => {})

/** Closes the panel around, with its movement. */
export const useCloseSheet = () => use(CloseContext)
