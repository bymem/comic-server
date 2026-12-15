import { createContext, type ReactNode } from 'react'
import { Platform } from 'react-native'

/** TV: true around the first item of a list; its control takes the remote's focus when the page opens. */
export const tvPreferredFocus = createContext(false)

/** TV: wraps a list's first item, so the page opens with the remote on it (not on a menu or button). */
export function TVFirstFocus({ when = true, children }: { when?: boolean; children: ReactNode }) {
	if (!Platform.isTV) {
		return children
	}
	return <tvPreferredFocus.Provider value={when}>{children}</tvPreferredFocus.Provider>
}
