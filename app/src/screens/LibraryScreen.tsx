import { useLocalSearchParams } from 'expo-router'
import { useState } from 'react'

import { SeriesSort, useLibrariesGet, useSeriesListInfinite } from '~/api/generated'
import { SeriesCard } from '~/components/browse/Cards'
import { CoverGrid } from '~/components/browse/CoverGrid'
import { type SortValue, SortMenu } from '~/components/browse/SortMenu'
import { ScreenHeader } from '~/components/Screen'
import { Text } from '~/components/ui'
import { count } from '~/lib/format'

/** One library's series as a cover grid. */
export default function LibraryScreen() {
	const { libraryId } = useLocalSearchParams<{ libraryId: string }>()
	const library = useLibrariesGet(libraryId)
	const [sort, setSort] = useState<SortValue>('name')

	const series = useSeriesListInfinite(
		{ libraryId, sort: sort === 'name' ? SeriesSort.Name : SeriesSort.Added, descending: sort === 'added', limit: 60 },
		{ query: { initialPageParam: undefined, getNextPageParam: (page) => page.nextCursor ?? undefined } },
	)
	const items = series.data?.pages.flatMap((page) => page.items ?? []) ?? []

	return (
		<CoverGrid
			items={items}
			keyOf={(item) => item.id!}
			renderItem={(item) => <SeriesCard series={item} />}
			header={
				<ScreenHeader
					title={library.data?.name ?? ' '}
					backTo="/library/libraries"
					backLabel="Libraries"
					subtitle={library.data ? `${count(library.data.seriesCount, 'series', 'series')} · ${count(library.data.bookCount, 'book')}` : ' '}
					actions={<SortMenu value={sort} onChange={setSort} />}
				/>
			}
			empty={<Text className="p-2 text-foreground-muted">No series yet. New books show up while a scan runs.</Text>}
			isLoading={series.isLoading}
			hasNextPage={series.hasNextPage}
			isFetchingNextPage={series.isFetchingNextPage}
			fetchNextPage={series.fetchNextPage}
			refreshing={series.isRefetching && !series.isFetchingNextPage}
			onRefresh={series.refetch}
		/>
	)
}
