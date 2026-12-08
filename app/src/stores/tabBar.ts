import { create } from 'zustand'

type TabBarState = {
	/** Phones: folded into a round button showing only the active tab (scrolling down a page). */
	folded: boolean
	fold: () => void
	unfold: () => void
	/** A page is in select mode: its selection bar takes the tab bar's place (phones). */
	selecting: boolean
	setSelecting: (selecting: boolean) => void
}

/** The phone tab bar folds away while reading down a page and unfolds on scrolling up, at the top, or on a tap. */
export const useTabBar = create<TabBarState>((set, get) => ({
	folded: false,
	// Only set when it changes, so scrolling doesn't re-render the tab bar on every event
	fold: () => !get().folded && set({ folded: true }),
	unfold: () => get().folded && set({ folded: false }),
	selecting: false,
	setSelecting: (selecting) => get().selecting !== selecting && set({ selecting }),
}))
