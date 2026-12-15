import { createContext, type ReactNode } from 'react'

/** TV: true around the first item of a list (tvFirstFocus.tv.tsx); never set here. */
export const tvPreferredFocus = createContext(false)

/** TV: the page opens with the remote on this item (tvFirstFocus.tv.tsx). Phones, tablets and the web: just the item. */
export function TVFirstFocus({ children }: { when?: boolean; children: ReactNode }) {
	return children
}
