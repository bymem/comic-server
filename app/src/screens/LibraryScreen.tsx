import { router, useLocalSearchParams } from 'expo-router'
import { Settings } from 'lucide-react-native'
import { useState } from 'react'
import { Pressable, View } from 'react-native'

import { BookSort, SeriesSort, useBooksListInfinite, useLibrariesGet, useSeriesListInfinite } from '~/api/generated'
import { useBrowseFilter } from '~/components/browse/BrowseFilter'
import { BrowseToolbar, type SortField, useSort } from '~/components/browse/BrowseToolbar'
import { BookCard, SeriesCard } from '~/components/browse/Cards'
import { CoverGrid } from '~/components/browse/CoverGrid'
import { BookRow, SeriesRow } from '~/components/browse/Rows'
import { SortMenu } from '~/components/browse/SortMenu'
import { ScreenHeader } from '~/components/Screen'
import { Segmented } from '~/components/Segmented'
import { Icon, Text } from '~/components/ui'
import { count } from '~/lib/format'
import { useDesktopLayout } from '~/lib/useDesktopLayout'
import { useAuthStore } from '~/stores/auth'
import { useBrowseView } from '~/stores/browseView'

type Tab = 'series' | 'books'

const tabs = [
	{ value: 'series', label: 'Series' },
	{ value: 'books', label: 'Books' },
] as const

const seriesSorts: SortField<SeriesSort>[] = [
	{ value: SeriesSort.Name, label: 'Name' },
	{ value: SeriesSort.Added, label: 'Date added', descending: true },
]

const bookSorts: SortField<BookSort>[] = [
	{ value: BookSort.Title, label: 'Title' },
	{ value: BookSort.Added, label: 'Date added', descending: true },
]

/**
 * One library's series as a cover grid. Desktop (Stump-like): Series / Books tabs in the top bar, and a
 * toolbar with the cover size, sort and grid/table switch.
 */
export default function LibraryScreen() {
	const { libraryId } = useLocalSearchParams<{ libraryId: string }>()
	const library = useLibrariesGet(libraryId)
	const desktop = useDesktopLayout()
	const isAdmin = useAuthStore((state) => state.user?.isAdmin)
	const layout = useBrowseView((state) => state.layout)
	const table = desktop && layout === 'table'
	const [tab, setTab] = useState<Tab>('series')
	const seriesSort = useSort(seriesSorts, SeriesSort.Name)
	const bookSort = useSort(bookSorts, BookSort.Title)
	// Desktop: search and filters, kept when switching between Series and Books
	const filter = useBrowseFilter()

	const series = useSeriesListInfinite(
		{ libraryId, sort: seriesSort.sort.by, descending: seriesSort.sort.descending, limit: 60, ...filter.params },
		{ query: { enabled: tab === 'series', initialPageParam: undefined, getNextPageParam: (page) => page.nextCursor ?? undefined } },
	)
	const books = useBooksListInfinite(
		{ libraryId, sort: bookSort.sort.by, descending: bookSort.sort.descending, limit: 60, ...filter.params },
		{ query: { enabled: tab === 'books', initialPageParam: undefined, getNextPageParam: (page) => page.nextCursor ?? undefined } },
	)
	const list = tab === 'series' ? series : books
	const seriesItems = series.data?.pages.flatMap((page) => page.items ?? []) ?? []
	const bookItems = books.data?.pages.flatMap((page) => page.items ?? []) ?? []

	const header = (
		<View className="gap-4">
			<ScreenHeader
				title={library.data?.name ?? ' '}
				// Desktop: no parent (libraries are top level in the sidebar)
				backTo={desktop ? undefined : '/library/libraries'}
				backLabel={desktop ? undefined : 'Libraries'}
				subtitle={library.data ? `${count(library.data.seriesCount, 'series', 'series')} · ${count(library.data.bookCount, 'book')}` : ' '}
				actions={
					desktop ? (
						<View className="flex-row items-center gap-2">
							<Segmented compact options={tabs} value={tab} onChange={setTab} />
							{isAdmin && (
								<Pressable
									onPress={() => router.push(`/settings/libraries/${libraryId}`)}
									aria-label="Library settings"
									role="link"
									className="squircle h-8 w-8 items-center justify-center rounded-md web:hover:bg-background-surface-hover"
								>
									<Icon as={Settings} size={16} className="text-foreground-muted" />
								</Pressable>
							)}
						</View>
					) : (
						<SortMenu value={seriesSort.sort.by === SeriesSort.Added ? 'added' : 'name'} onChange={(value) => seriesSort.pick(value === 'added' ? SeriesSort.Added : SeriesSort.Name)} />
					)
				}
			/>
			{desktop &&
				(tab === 'series' ? (
					<BrowseToolbar fields={seriesSorts} sort={seriesSort.sort} onSort={seriesSort.setSort} filter={filter} />
				) : (
					<BrowseToolbar fields={bookSorts} sort={bookSort.sort} onSort={bookSort.setSort} filter={filter} />
				))}
		</View>
	)

	const shared = {
		header,
		table,
		isLoading: list.isLoading,
		hasNextPage: list.hasNextPage,
		isFetchingNextPage: list.isFetchingNextPage,
		fetchNextPage: list.fetchNextPage,
		refreshing: list.isRefetching && !list.isFetchingNextPage,
		onRefresh: list.refetch,
	}

	return tab === 'series' ? (
		<CoverGrid
			{...shared}
			items={seriesItems}
			keyOf={(item) => item.id!}
			renderItem={(item) => (table ? <SeriesRow series={item} /> : <SeriesCard series={item} />)}
			empty={<Text className="p-2 text-foreground-muted">{filter.count || filter.params.search ? 'Nothing matches.' : 'No series yet. New books show up while a scan runs.'}</Text>}
		/>
	) : (
		<CoverGrid
			{...shared}
			items={bookItems}
			keyOf={(item) => item.id!}
			renderItem={(item) => (table ? <BookRow book={item} showSeries /> : <BookCard book={item} subtitle={item.seriesName} />)}
			empty={<Text className="p-2 text-foreground-muted">{filter.count || filter.params.search ? 'Nothing matches.' : 'No books yet.'}</Text>}
		/>
	)
}
