import { type Href, useSegments } from 'expo-router'

/**
 * Links to series/book/list pages inside the current tab, so the tab's own back stack is kept
 * (e.g. a series opened from Lists opens at /lists/series/…; Library's Lists page opens lists at /library/…).
 */
export function useBrowseHref() {
	const segments = useSegments() as string[]
	const tab = ['library', 'lists'].includes(segments[1]) ? `/${segments[1]}` : ''
	// List pages live in the Library tab when opened from there, otherwise in the Lists tab
	const listBase = tab === '/library' ? '/library' : '/lists'
	return {
		/** The tab's first page, for back buttons on pages opened by URL. */
		root: (tab || '/') as Href,
		series: (id: string) => `${tab}/series/${id}` as Href,
		book: (id: string) => `${tab}/book/${id}` as Href,
		/** The page with every list: the Lists tab, or Library → Lists. */
		lists: (tab === '/library' ? '/library/lists' : '/lists') as Href,
		/** The books with a name: a writer, a character, a genre, a tag … (see nameFields). */
		name: (field: string, name: string) => `${tab}/by?field=${field}&name=${encodeURIComponent(name)}` as Href,
		/** A list page, e.g. list('favorites'), list(`smart/${id}`). */
		list: (path: string) => `${listBase}/${path}` as Href,
	}
}
