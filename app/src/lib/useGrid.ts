import { useWindowDimensions } from 'react-native'

import { tvScale } from '~/lib/tvScale'
import { useDesktopLayout } from '~/lib/useDesktopLayout'
import { useBrowseView } from '~/stores/browseView'
import { useSidebarInset } from '~/stores/sidebar'

/**
 * Columns for cover grids: as many as fit at a minimum cover width — phones get 2, iPads 4–6,
 * desktops more. Width only decides the count; the layout itself is chosen by input type.
 */
export function useGrid() {
	const { width } = useWindowDimensions()
	const desktop = useDesktopLayout()
	// Desktop: the toolbar's cover size slider
	const coverSize = useBrowseView((state) => state.coverSize)
	const contentWidth = width - useSidebarInset()
	// Desktop: the page's 20 px padding and closer covers, as dense as desktop apps
	// TV: everything larger, like the text
	const padding = desktop ? 20 : (contentWidth >= 640 ? 24 : 20) * tvScale
	const gap = desktop ? 12 : (contentWidth >= 640 ? 16 : 12) * tvScale
	const minCover = desktop ? coverSize : (contentWidth >= 640 ? 140 : 150) * tvScale
	const columns = Math.max(2, Math.floor((contentWidth - 2 * padding + gap) / (minCover + gap)))
	return { columns, padding, gap, coverWidth: (contentWidth - 2 * padding - gap * (columns - 1)) / columns }
}
