import { useWindowDimensions } from 'react-native'

import { useDesktopLayout } from '~/lib/useDesktopLayout'

/** Sidebar width in the desktop layout (see (tabs)/_layout.tsx). */
const sidebarWidth = 240

/**
 * Columns for cover grids: as many as fit at a minimum cover width — phones get 3, iPads 4–6,
 * desktops more. Width only decides the count; the layout itself is chosen by input type.
 */
export function useGrid() {
	const { width } = useWindowDimensions()
	const desktop = useDesktopLayout()
	const contentWidth = width - (desktop ? sidebarWidth : 0)
	const padding = contentWidth >= 640 ? 24 : 16
	const gap = contentWidth >= 640 ? 16 : 12
	const minCover = desktop ? 150 : contentWidth >= 640 ? 140 : 100
	const columns = Math.max(2, Math.floor((contentWidth - 2 * padding + gap) / (minCover + gap)))
	return { columns, padding, gap, coverWidth: (contentWidth - 2 * padding - gap * (columns - 1)) / columns }
}
