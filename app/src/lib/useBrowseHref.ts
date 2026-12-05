import { type Href, useSegments } from 'expo-router'

/**
 * Links to series/book pages inside the current tab, so the tab's own back stack is kept
 * (e.g. a series opened from Search opens at /search/series/…).
 */
export function useBrowseHref() {
	const segments = useSegments() as string[]
	const tab = segments[1] === 'library' || segments[1] === 'search' ? `/${segments[1]}` : ''
	return {
		/** The tab's first page, for back buttons on pages opened by URL. */
		root: (tab || '/') as Href,
		series: (id: string) => `${tab}/series/${id}` as Href,
		book: (id: string) => `${tab}/book/${id}` as Href,
	}
}
