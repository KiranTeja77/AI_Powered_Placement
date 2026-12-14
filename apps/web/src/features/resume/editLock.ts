import { createContext, useContext } from 'react'

/** True while the analysis is from an older analyzer: its skills cannot be edited until it is re-run. */
export const EditLockContext = createContext(false)

export const useEditLocked = () => useContext(EditLockContext)

export const LOCKED_MESSAGE = 'Re-run the analysis to edit skills'
