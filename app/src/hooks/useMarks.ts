import { useQueryClient } from '@tanstack/react-query'

import {
	collectionsDontWantToReadBook,
	collectionsDontWantToReadSeries,
	collectionsFavoriteBook,
	collectionsFavoriteSeries,
	collectionsUnfavoriteBook,
	collectionsUnfavoriteSeries,
	collectionsWantToReadBook,
	collectionsWantToReadSeries,
	getBooksGetQueryKey,
	getCollectionsFavoritesQueryKey,
	getCollectionsWantToReadQueryKey,
	getSeriesGetQueryKey,
} from '~/api/generated'

export type Mark = 'favorite' | 'wantToRead'
export type MarkTarget = 'book' | 'series'

/** [set, clear] for each mark and target. */
const calls: Record<Mark, Record<MarkTarget, [(id: string) => Promise<void>, (id: string) => Promise<void>]>> = {
	favorite: {
		book: [collectionsFavoriteBook, collectionsUnfavoriteBook],
		series: [collectionsFavoriteSeries, collectionsUnfavoriteSeries],
	},
	wantToRead: {
		book: [collectionsWantToReadBook, collectionsDontWantToReadBook],
		series: [collectionsWantToReadSeries, collectionsDontWantToReadSeries],
	},
}

/** Sets or clears a heart / "want to read", then refreshes the page and the list that show it. */
export function useSetMark() {
	const queryClient = useQueryClient()
	return async (mark: Mark, target: MarkTarget, id: string, on: boolean) => {
		const [set, clear] = calls[mark][target]
		await (on ? set(id) : clear(id))
		queryClient.invalidateQueries({ queryKey: target === 'book' ? getBooksGetQueryKey(id) : getSeriesGetQueryKey(id) })
		queryClient.invalidateQueries({ queryKey: mark === 'favorite' ? getCollectionsFavoritesQueryKey() : getCollectionsWantToReadQueryKey() })
	}
}
