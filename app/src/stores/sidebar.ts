import { create } from 'zustand'

import { useDesktopLayout } from '~/lib/useDesktopLayout'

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

/**
 * Desktop: how far a page's content starts from the window's left edge, clear of the floating sidebar.
 * The page itself (its background) runs under the sidebar, the full width of the window.
 */
export function useSidebarInset() {
	const desktop = useDesktopLayout()
	const hidden = useSidebar((state) => state.hidden)
	return desktop && !hidden ? sidebarSpace : 0
}
