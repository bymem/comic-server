import { create } from 'zustand'

type SearchOverlayState = {
	open: boolean
	show: () => void
	hide: () => void
}

/** Search is an overlay over the current page (the round button by the tab bar, the sidebar, or `/`). */
export const useSearchOverlay = create<SearchOverlayState>((set) => ({
	open: false,
	show: () => set({ open: true }),
	hide: () => set({ open: false }),
}))
