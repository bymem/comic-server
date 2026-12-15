import { router, useLocalSearchParams } from 'expo-router'
import { Settings } from 'lucide-react-native'
import { useState } from 'react'
import { View } from 'react-native'

import { BookSort, type SeriesDetailDto, SeriesSort, useBooksListInfinite, useLibrariesGet, useSeriesListInfinite } from '~/api/generated'
import { ActiveFilters, useBrowseFilter } from '~/components/browse/BrowseFilter'
import { BrowseToolbar, PhoneActions, type SortField, useSort } from '~/components/browse/BrowseToolbar'
import { BookCard, SeriesCard } from '~/components/browse/Cards'
import { CoverGrid } from '~/components/browse/CoverGrid'
import { BookRow, SeriesRow } from '~/components/browse/Rows'
import { ScreenHeader } from '~/components/Screen'
import { Segmented } from '~/components/Segmented'
import { Icon, Text } from '~/components/ui'
import { count } from '~/lib/format'
import { useBrowseHref } from '~/lib/useBrowseHref'
import { useDesktopLayout } from '~/lib/useDesktopLayout'
import { useAuthStore } from '~/stores/auth'
import { useBrowseView } from '~/stores/browseView'
import { Pressable } from '~/components/ui/pressable'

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

/** The library route. */
export default function LibraryScreen() {
	const { libraryId } = useLocalSearchParams<{ libraryId: string }>()
	return <FolderView libraryId={libraryId} />
}

/**
 * One library's series as a cover grid, or with `parent` a Parent series (a folder of series, e.g. Batman's
 * arcs) shown the same way: its series and one-shots, its books in the Books tab. Desktop (Stump-like):
 * Series / Books tabs in the top bar, and a toolbar with the cover size, sort and grid/table switch.
 */
export function FolderView({ libraryId, parent }: { libraryId: string; parent?: SeriesDetailDto }) {
	const library = useLibrariesGet(libraryId, { query: { enabled: !parent } })
	const href = useBrowseHref()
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
		{ libraryId, parentId: parent?.id, sort: seriesSort.sort.by, descending: seriesSort.sort.descending, limit: 60, ...filter.params },
		{ query: { enabled: tab === 'series', initialPageParam: undefined, getNextPageParam: (page) => page.nextCursor ?? undefined } },
	)
	const books = useBooksListInfinite(
		// A Parent's books: every book below it
		{ ...(parent ? { seriesId: parent.id } : { libraryId }), sort: bookSort.sort.by, descending: bookSort.sort.descending, limit: 60, ...filter.params },
		{ query: { enabled: tab === 'books', initialPageParam: undefined, getNextPageParam: (page) => page.nextCursor ?? undefined } },
	)
	const list = tab === 'series' ? series : books
	const seriesItems = series.data?.pages.flatMap((page) => page.items ?? []) ?? []
	const bookItems = books.data?.pages.flatMap((page) => page.items ?? []) ?? []

	// Phones: the filter button and the sort of the tab that's open in the header (desktop: the toolbar)
	const phoneActions =
		tab === 'series' ? (
			<PhoneActions fields={seriesSorts} sort={seriesSort.sort} onSort={seriesSort.setSort} filter={filter} />
		) : (
			<PhoneActions fields={bookSorts} sort={bookSort.sort} onSort={bookSort.setSort} filter={filter} />
		)

	const header = (
		<View className="gap-4">
			{parent ? (
				// A Parent: back to the folder above (or its library)
				<ScreenHeader
					title={parent.name ?? ''}
					backTo={parent.parentId ? href.series(parent.parentId) : desktop ? `/library/${parent.libraryId}` : href.root}
					backLabel={parent.parentName ?? parent.libraryName ?? undefined}
					subtitle={`${count(parent.childCount, 'series', 'series')} · ${count(parent.bookCount, 'book')}`}
					actions={desktop ? <Segmented compact options={tabs} value={tab} onChange={setTab} /> : phoneActions}
				/>
			) : (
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
							phoneActions
						)
					}
				/>
			)}
			{desktop &&
				(tab === 'series' ? (
					<BrowseToolbar fields={seriesSorts} sort={seriesSort.sort} onSort={seriesSort.setSort} filter={filter} />
				) : (
					<BrowseToolbar fields={bookSorts} sort={bookSort.sort} onSort={bookSort.setSort} filter={filter} />
				))}
			{/* Phones: the Series / Books switch across the page, and the filters that are on below it */}
			{!desktop && <Segmented options={tabs} value={tab} onChange={setTab} />}
			{!desktop && <ActiveFilters filter={filter} />}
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
