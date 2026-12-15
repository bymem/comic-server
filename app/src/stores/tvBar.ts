import type { ReactNode } from 'react'
import { create } from 'zustand'

type TvBarState = {
	/** The page on screen's buttons (filter, options): the TV shows them on the right of its top bar. */
	actions: ReactNode
	/** Which page set them, so a page leaving only clears its own. */
	owner: object | null
	setActions: (owner: object, actions: ReactNode) => void
	clear: (owner: object) => void
}

/** TV: the top bar holds the current page's buttons (a page has no header row of its own there). */
export const useTvBar = create<TvBarState>((set, get) => ({
	actions: null,
	owner: null,
	setActions: (owner, actions) => set({ owner, actions }),
	clear: (owner) => get().owner === owner && set({ owner: null, actions: null }),
}))
