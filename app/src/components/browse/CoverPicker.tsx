import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { ActivityIndicator, FlatList, View } from 'react-native'

import { BookSort, booksSetCover, seriesSetCover, useBooksListInfinite, useBooksPages } from '~/api/generated'
import { errorMessage } from '~/api/fetcher'
import { Cover } from '~/components/browse/Cover'
import { ListGroup, ListRow } from '~/components/List'
import { Sheet } from '~/components/Sheet'
import { Text } from '~/components/ui'
import { Pressable } from '~/components/ui/pressable'

type Tile = { key: string; title: string; url?: string | null; thumbhash?: string | null; chosen: boolean; onPress?: () => void }

/**
 * Admin: pick a book's cover from its pages (EPUBs keep their own cover). The first page is the automatic
 * choice, so picking it goes back to automatic.
 */
export function BookCoverSheet({ bookId, coverPage, onClose }: { bookId: string; coverPage?: number | null; onClose: () => void }) {
	const pages = useBooksPages(bookId)
	const pick = useSave(onClose)
	const current = coverPage ?? 1
	const tiles: Tile[] = (pages.data ?? []).map((page) => ({
		key: String(page.number),
		title: `Page ${page.number}`,
		url: page.thumbnailUrl,
		chosen: page.number === current,
		onPress: () => pick.run(() => booksSetCover(bookId, { page: page.number === 1 ? null : page.number! })),
	}))
	return (
		<Sheet title="Choose cover" onClose={onClose}>
			<CoverTiles tiles={tiles} loading={pages.isLoading || pick.busy} error={pick.error} />
		</Sheet>
	)
}

/** Admin: pick the book whose cover a series shows, or Automatic (the first book). */
export function SeriesCoverSheet({ seriesId, coverBookId, onClose }: { seriesId: string; coverBookId?: string | null; onClose: () => void }) {
	const books = useBooksListInfinite(
		{ seriesId, sort: BookSort.Number, limit: 100 },
		{ query: { initialPageParam: undefined, getNextPageParam: (page) => page.nextCursor ?? undefined } },
	)
	const pick = useSave(onClose)
	const tiles: Tile[] = (books.data?.pages.flatMap((page) => page.items ?? []) ?? []).map((book) => ({
		key: book.id!,
		title: book.title ?? '',
		url: book.thumbnail?.url,
		thumbhash: book.thumbnail?.thumbhash,
		chosen: book.id === coverBookId,
		onPress: () => pick.run(() => seriesSetCover(seriesId, { bookId: book.id })),
	}))
	return (
		<Sheet title="Choose cover" onClose={onClose}>
			<ListGroup plain>
				<ListRow label="Automatic" value={coverBookId ? undefined : 'Chosen'} onPress={() => pick.run(() => seriesSetCover(seriesId, { bookId: null }))} />
			</ListGroup>
			<CoverTiles
				tiles={tiles}
				loading={books.isLoading || pick.busy}
				error={pick.error}
				onEndReached={() => books.hasNextPage && !books.isFetchingNextPage && books.fetchNextPage()}
			/>
		</Sheet>
	)
}

/** Saves the choice, then refreshes everything (covers show on many pages) and closes. */
function useSave(onClose: () => void) {
	const queryClient = useQueryClient()
	const [busy, setBusy] = useState(false)
	const [error, setError] = useState<string>()
	const run = async (save: () => Promise<unknown>) => {
		setBusy(true)
		setError(undefined)
		try {
			await save()
			await queryClient.invalidateQueries()
			onClose()
		} catch (e) {
			setError(errorMessage(e))
			setBusy(false)
		}
	}
	return { run, busy, error }
}

/** Three covers a row; the chosen one is marked "Cover". */
function CoverTiles({ tiles, loading, error, onEndReached }: { tiles: Tile[]; loading: boolean; error?: string; onEndReached?: () => void }) {
	// Empty tiles fill the last row, so its covers are as wide as the others
	const filled = tiles.concat(Array.from({ length: (3 - (tiles.length % 3)) % 3 }, (_, i) => ({ key: `fill-${i}`, title: '', chosen: false })))
	return (
		<>
			<FlatList
				className="grow-0"
				data={filled}
				keyExtractor={(tile) => tile.key}
				numColumns={3}
				columnWrapperClassName="gap-3"
				contentContainerClassName="gap-3"
				onEndReached={onEndReached}
				renderItem={({ item }) =>
					!item.onPress ? (
						<View className="flex-1" />
					) : (
					// TV: the cover shows the remote's focus overlay itself
					<Pressable tvFocus="self" className="flex-1" onPress={loading ? undefined : item.onPress} role="button" aria-label={item.title}>
						<Cover thumbnail={item.url ? { url: item.url, thumbhash: item.thumbhash } : null} title={item.title} badge={item.chosen ? 'Cover' : undefined} />
					</Pressable>
					)
				}
			/>
			{loading && <ActivityIndicator />}
			{error && <Text className="text-fill-danger">{error}</Text>}
		</>
	)
}
