import { create } from 'zustand'

import { useDesktopLayout, useSideRail } from '~/lib/useDesktopLayout'

const key = 'comicserver.sidebar'

/** Saved per device (web: localStorage), like the theme. */
function savedHidden(): boolean {
	return typeof localStorage !== 'undefined' && localStorage.getItem(key) === 'hidden'
}

type SidebarState = {
	/** Desktop: the sidebar is put away (the top bar's button), the pages use the whole width. */
	hidden: boolean
	toggle: () => void
}

export const useSidebar = create<SidebarState>((set, get) => ({
	hidden: savedHidden(),
	toggle: () => {
		const hidden = !get().hidden
		if (typeof localStorage !== 'undefined') {
			localStorage.setItem(key, hidden ? 'hidden' : 'shown')
		}
		set({ hidden })
	},
}))

/** The floating sidebar's width plus its 8px inset from the window's edge. */
export const sidebarSpace = 232

/** Tablet sideways: the rail's width (60) plus its 16px inset from the window's edge. */
export const railSpace = 76

/**
 * How far a page's content starts from the window's left edge, clear of the desktop's floating sidebar or
 * a sideways tablet's tab rail. The page itself (its background) runs under them, the full width of the window.
 */
export function useSidebarInset() {
	const desktop = useDesktopLayout()
	const rail = useSideRail()
	const hidden = useSidebar((state) => state.hidden)
	if (rail) {
		return railSpace
	}
	return desktop && !hidden ? sidebarSpace : 0
}
