import { View } from 'react-native'

import { type BookDto, MarkSort, type SeriesDto, useCollectionsFavorites, useCollectionsWantToRead } from '~/api/generated'
import { ActiveFilters, useBrowseFilter } from '~/components/browse/BrowseFilter'
import { BrowseToolbar, PhoneActions, type SortField, useSort } from '~/components/browse/BrowseToolbar'
import { BookCard, SeriesCard } from '~/components/browse/Cards'
import { CoverGrid } from '~/components/browse/CoverGrid'
import { BookRow, SeriesRow } from '~/components/browse/Rows'
import { SelectMenuItem, SelectionProvider, useSelection } from '~/components/browse/Selection'
import { OptionsMenu } from '~/components/browse/SortMenu'
import { ScreenHeader } from '~/components/Screen'
import { Text } from '~/components/ui'
import type { Mark } from '~/hooks/useMarks'
import { count } from '~/lib/format'
import { useBrowseHref } from '~/lib/useBrowseHref'
import { useDesktopLayout } from '~/lib/useDesktopLayout'
import { useBrowseView } from '~/stores/browseView'

type Item = { series: SeriesDto } | { book: BookDto }

const titles: Record<Mark, { title: string; empty: string }> = {
	favorite: { title: 'Favorites', empty: 'Tap the heart on a book or series to add it here.' },
	wantToRead: { title: 'Want to read', empty: 'Tap "Want to read" on a book or series to add it here.' },
}

const sorts: SortField<MarkSort>[] = [
	{ value: MarkSort.Added, label: 'Date added', descending: true },
	{ value: MarkSort.Name, label: 'Name' },
]

/** Favorites or Want to read (spec 6.2, 6.3): series first, then books, most recently added first. */
export default function MarkedScreen({ mark }: { mark: Mark }) {
	const desktop = useDesktopLayout()
	const layout = useBrowseView((state) => state.layout)
	const table = desktop && layout === 'table'
	// Sorted and filtered by the server (desktop: the toolbar's search and filters)
	const { sort, setSort } = useSort(sorts, MarkSort.Added)
	const filter = useBrowseFilter()
	const params = { sort: sort.by, descending: sort.descending, ...filter.params }
	// Both hooks are called (hook rules); only the one in use fetches
	const favorites = useCollectionsFavorites(params, { query: { enabled: mark === 'favorite' } })
	const wantToRead = useCollectionsWantToRead(params, { query: { enabled: mark === 'wantToRead' } })
	const query = mark === 'favorite' ? favorites : wantToRead
	const href = useBrowseHref()
	const series = query.data?.series ?? []
	const books = query.data?.books ?? []
	const items: Item[] = [...series.map((item) => ({ series: item })), ...books.map((book) => ({ book }))]
	const selection = useSelection()
	const bookIds = (query.data?.books ?? []).map((book) => book.id!)

	return (
		<View className="flex-1">
			<SelectionProvider value={selection.value}>
				<CoverGrid
					items={items}
					keyOf={(item) => ('series' in item ? `s${item.series.id}` : `b${item.book.id}`)}
					table={table}
					renderItem={(item) =>
						'series' in item ? (
							table ? <SeriesRow series={item.series} /> : <SeriesCard series={item.series} />
						) : table ? (
							<BookRow book={item.book} showSeries />
						) : (
							<BookCard book={item.book} subtitle={item.book.seriesName} />
						)
					}
					header={
						<View className="gap-4">
							<ScreenHeader
								title={titles[mark].title}
								backTo={href.root}
								backLabel="Back"
								subtitle={query.data ? `${count(series.length, 'series', 'series')} · ${count(books.length, 'book')}` : ' '}
								actions={
									desktop ? (
										// Desktop: the sort is in the toolbar
										<OptionsMenu>
											<SelectMenuItem selection={selection} allIds={bookIds} />
										</OptionsMenu>
									) : (
										<PhoneActions fields={sorts} sort={sort} onSort={setSort} filter={filter} divider={bookIds.length > 0 && !selection.selecting}>
											<SelectMenuItem selection={selection} allIds={bookIds} />
										</PhoneActions>
									)
								}
							/>
							{desktop ? <BrowseToolbar fields={sorts} sort={sort} onSort={setSort} filter={filter} /> : <ActiveFilters filter={filter} />}
						</View>
					}
					empty={<Text className="px-2 text-foreground-muted">{filter.count || filter.params.search ? 'Nothing matches.' : titles[mark].empty}</Text>}
					isLoading={query.isLoading}
					hasNextPage={false}
					isFetchingNextPage={false}
					fetchNextPage={() => {}}
					refreshing={query.isRefetching}
					onRefresh={query.refetch}
				/>
			</SelectionProvider>
			{selection.bar}
		</View>
	)
}
