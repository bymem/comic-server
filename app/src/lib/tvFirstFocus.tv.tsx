import { createContext, type ReactNode } from 'react'

/** True around the first item of a list; its control takes the remote's focus when the page opens. */
export const tvPreferredFocus = createContext(false)

/** TV (tvFirstFocus.tsx elsewhere): wraps a list's first item, so the page opens with the remote on it (not on a menu or button). */
export function TVFirstFocus({ when = true, children }: { when?: boolean; children: ReactNode }) {
	return <tvPreferredFocus.Provider value={when}>{children}</tvPreferredFocus.Provider>
}
