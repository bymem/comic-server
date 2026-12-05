import type { PageDto, PageFit } from '~/api/generated'

/**
 * Groups pages into what is shown at once: single pages, or two-page spreads on wide screens.
 * The cover (page 1) and wide pages (already a spread on their own) always stand alone.
 */
export function buildSpreads(pages: PageDto[], spreads: boolean): number[][] {
	const isWide = (page: PageDto) => (page.width ?? 0) > (page.height ?? 0)
	const groups: number[][] = []
	for (let i = 0; i < pages.length; i++) {
		const page = pages[i]
		const next = pages[i + 1]
		if (spreads && i > 0 && !isWide(page) && next && !isWide(next)) {
			groups.push([page.number!, next.number!])
			i++
		} else {
			groups.push([page.number!])
		}
	}
	return groups
}

export function spreadIndexOf(groups: number[][], page: number): number {
	const index = groups.findIndex((group) => group.includes(page))
	return index < 0 ? 0 : index
}

/**
 * On-screen size of a spread (one or two pages side by side at a common height) for a fit mode.
 * Larger than the screen in one direction = that direction scrolls.
 */
export function spreadSize(pages: PageDto[], fit: PageFit, screen: { width: number; height: number }) {
	// Width at height 1: the sum of the pages' aspect ratios
	const aspect = pages.reduce((sum, page) => sum + (page.width ?? 1) / (page.height ?? 1), 0)
	const height =
		fit === 'Width' ? screen.width / aspect : fit === 'Height' ? screen.height : Math.min(screen.height, screen.width / aspect)
	return {
		width: height * aspect,
		height,
		pageWidths: pages.map((page) => (height * (page.width ?? 1)) / (page.height ?? 1)),
	}
}
