import { useWindowDimensions } from 'react-native'

import { useDesktopLayout } from '~/lib/useDesktopLayout'

/** Sidebar width in the desktop layout, with its 8px inset (see (tabs)/_layout.tsx). */
const sidebarWidth = 232

/**
 * Columns for cover grids: as many as fit at a minimum cover width — phones get 2, iPads 4–6,
 * desktops more. Width only decides the count; the layout itself is chosen by input type.
 */
export function useGrid() {
	const { width } = useWindowDimensions()
	const desktop = useDesktopLayout()
	const contentWidth = width - (desktop ? sidebarWidth : 0)
	// Desktop: the page's 20 px padding and closer covers, as dense as desktop apps
	const padding = desktop ? 20 : contentWidth >= 640 ? 24 : 20
	const gap = desktop ? 12 : contentWidth >= 640 ? 16 : 12
	const minCover = desktop ? 130 : contentWidth >= 640 ? 140 : 150
	const columns = Math.max(2, Math.floor((contentWidth - 2 * padding + gap) / (minCover + gap)))
	return { columns, padding, gap, coverWidth: (contentWidth - 2 * padding - gap * (columns - 1)) / columns }
}
