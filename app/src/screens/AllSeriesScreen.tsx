import type { Href } from 'expo-router'
import { View } from 'react-native'

import { SeriesSort, useSeriesListInfinite, useLibrariesList } from '~/api/generated'
import { useBrowseFilter } from '~/components/browse/BrowseFilter'
import { BrowseToolbar, type SortField, useSort } from '~/components/browse/BrowseToolbar'
import { SeriesCard } from '~/components/browse/Cards'
import { CoverGrid } from '~/components/browse/CoverGrid'
import { SeriesRow } from '~/components/browse/Rows'
import { type SortValue, SortMenu } from '~/components/browse/SortMenu'
import { ScreenHeader } from '~/components/Screen'
import { Text } from '~/components/ui'
import { count } from '~/lib/format'
import { useDesktopLayout } from '~/lib/useDesktopLayout'
import { useBrowseView } from '~/stores/browseView'

type Props = {
	/** The sort it opens with: Home's "New series" opens it newest first. */
	initialSort?: SortValue
	backTo: Href
	backLabel: string
}

const sorts: SortField<SeriesSort>[] = [
	{ value: SeriesSort.Name, label: 'Name' },
	{ value: SeriesSort.Added, label: 'Date added', descending: true },
]

/** Every series in every library, as a cover grid: A–Z or newest first. */
export default function AllSeriesScreen({ initialSort = 'name', backTo, backLabel }: Props) {
	const { sort, setSort, pick } = useSort(sorts, initialSort === 'added' ? SeriesSort.Added : SeriesSort.Name)
	const desktop = useDesktopLayout()
	const filter = useBrowseFilter()
	const layout = useBrowseView((state) => state.layout)
	const table = desktop && layout === 'table'
	// Totals of every library the user can see (the list pages have no count of their own)
	const libraries = useLibrariesList()
	const series = useSeriesListInfinite(
		{ sort: sort.by, descending: sort.descending, limit: 60, ...filter.params },
		{ query: { initialPageParam: undefined, getNextPageParam: (page) => page.nextCursor ?? undefined } },
	)
	const items = series.data?.pages.flatMap((page) => page.items ?? []) ?? []

	return (
		<CoverGrid
			items={items}
			keyOf={(item) => item.id!}
			table={table}
			renderItem={(item) => (table ? <SeriesRow series={item} /> : <SeriesCard series={item} />)}
			header={
				<View className="gap-4">
					<ScreenHeader
						title="Series"
						backTo={backTo}
						backLabel={backLabel}
						subtitle={libraries.data ? count(libraries.data.reduce((sum, library) => sum + (library.seriesCount ?? 0), 0), 'series', 'series') : ' '}
						actions={!desktop && <SortMenu value={sort.by === SeriesSort.Added ? 'added' : 'name'} onChange={(value) => pick(value === 'added' ? SeriesSort.Added : SeriesSort.Name)} />}
					/>
					{desktop && <BrowseToolbar fields={sorts} sort={sort} onSort={setSort} filter={filter} />}
				</View>
			}
			empty={<Text className="p-2 text-foreground-muted">No series yet.</Text>}
			isLoading={series.isLoading}
			hasNextPage={series.hasNextPage}
			isFetchingNextPage={series.isFetchingNextPage}
			fetchNextPage={series.fetchNextPage}
			refreshing={series.isRefetching && !series.isFetchingNextPage}
			onRefresh={series.refetch}
		/>
	)
}
