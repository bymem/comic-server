import { create } from 'zustand'

export type BrowseLayout = 'grid' | 'table'

const sizeKey = 'comicserver.coverSize'
const layoutKey = 'comicserver.browseLayout'

/** The cover size slider's range: a cover's least width in px (more columns when smaller). */
export const coverSizes = { min: 100, max: 220, standard: 130 }

/** Web keeps it in localStorage; native apps start from the defaults each time. */
function save(key: string, value: string) {
	if (typeof localStorage !== 'undefined') {
		localStorage.setItem(key, value)
	}
}

function savedSize(): number {
	const value = Number(typeof localStorage === 'undefined' ? NaN : localStorage.getItem(sizeKey))
	return value >= coverSizes.min && value <= coverSizes.max ? value : coverSizes.standard
}

function savedLayout(): BrowseLayout {
	return typeof localStorage !== 'undefined' && localStorage.getItem(layoutKey) === 'table' ? 'table' : 'grid'
}

type BrowseViewState = {
	/** Desktop: how wide grid covers are at least (the toolbar's slider). */
	coverSize: number
	setCoverSize: (size: number) => void
	/** Desktop: covers in a grid, or one row per item in a table. */
	layout: BrowseLayout
	setLayout: (layout: BrowseLayout) => void
}

/** How library, series and book pages show their items on desktop; saved per device (web: localStorage). */
export const useBrowseView = create<BrowseViewState>((set) => ({
	coverSize: savedSize(),
	setCoverSize: (coverSize) => {
		save(sizeKey, String(coverSize))
		set({ coverSize })
	},
	layout: savedLayout(),
	setLayout: (layout) => {
		save(layoutKey, layout)
		set({ layout })
	},
}))
