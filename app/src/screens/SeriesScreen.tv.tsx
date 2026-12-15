import { router, useLocalSearchParams } from 'expo-router'
import { useEffect } from 'react'
import { View } from 'react-native'

import { BookSort, SeriesKind, useBooksListInfinite, useSeriesGet } from '~/api/generated'
import { ActiveFilters, useBrowseFilter } from '~/components/browse/BrowseFilter'
import { PhoneActions, useSort } from '~/components/browse/BrowseToolbar'
import { BookCard } from '~/components/browse/Cards'
import { CoverGrid } from '~/components/browse/CoverGrid'
import { bookSorts, MarkAllReadItem } from '~/components/browse/SeriesMenu'
import { ScreenHeader } from '~/components/Screen'
import { Text } from '~/components/ui'
import { useBrowseHref } from '~/lib/useBrowseHref'
import { FolderView } from '~/screens/LibraryScreen'

/**
 * TV (SeriesScreen.tsx elsewhere): straight to the books, quick to get through with the remote: just the series'
 * name over its books; filter, sort and Mark all read sit in the top bar.
 */
export default function SeriesScreen() {
	const { id } = useLocalSearchParams<{ id: string }>()
	const series = useSeriesGet(id)
	const { sort, setSort } = useSort(bookSorts, BookSort.Number)
	const filter = useBrowseFilter()
	// Only a plain series lists its books here (a Parent shows as a library, a one-shot opens its book)
	const plain = series.data?.kind === SeriesKind.Series
	const books = useBooksListInfinite(
		{ seriesId: id, sort: sort.by, descending: sort.descending, limit: 60, ...filter.params },
		{ query: { enabled: plain, initialPageParam: undefined, getNextPageParam: (page) => page.nextCursor ?? undefined } },
	)
	const items = books.data?.pages.flatMap((page) => page.items ?? []) ?? []
	const data = series.data
	const href = useBrowseHref()

	// A one-shot's page is its book's (a link to the series of a loose book lands there)
	useEffect(() => {
		if (data?.kind === SeriesKind.OneShot && data.bookId) {
			router.replace(href.book(data.bookId))
		}
	}, [data?.kind, data?.bookId, href])

	// A folder of series (Batman's arcs): shown like a library
	if (data?.kind === SeriesKind.Parent) {
		return <FolderView libraryId={data.libraryId!} parent={data} />
	}

	return (
		<View className="flex-1">
			<CoverGrid
				cover={data?.cover?.url}
				items={items}
				keyOf={(book) => book.id!}
				renderItem={(book) => <BookCard book={book} />}
				header={
					<View className="gap-5 pb-2">
						<ScreenHeader
							title={data?.name ?? ''}
							actions={
								data && (
									<PhoneActions fields={bookSorts} sort={sort} onSort={setSort} filter={data.bookCount ? filter : undefined}>
										<MarkAllReadItem series={data} />
									</PhoneActions>
								)
							}
						/>
						{series.isError && <Text className="text-fill-danger">This series isn't available.</Text>}
						<ActiveFilters filter={filter} />
					</View>
				}
				isLoading={books.isLoading}
				hasNextPage={books.hasNextPage}
				isFetchingNextPage={books.isFetchingNextPage}
				fetchNextPage={books.fetchNextPage}
				refreshing={books.isRefetching && !books.isFetchingNextPage}
				onRefresh={() => {
					series.refetch()
					books.refetch()
				}}
			/>
		</View>
	)
}
