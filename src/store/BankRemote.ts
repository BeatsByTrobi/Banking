import { createContext, useContext } from 'react'

/** What the bank's loader tells the rest of the app about the copy saved on the server. */
export interface BankRemote {
  /** The server's latest bank revision, from /sync. Loads it if another window saved. */
  seen: (rev: number) => void
}

export const BankRemoteContext = createContext<BankRemote>({ seen: () => {} })
export const useBankRemote = () => useContext(BankRemoteContext)
