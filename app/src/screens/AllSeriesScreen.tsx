import type { Href } from 'expo-router'
import { useState } from 'react'

import { SeriesSort, useSeriesListInfinite, useLibrariesList } from '~/api/generated'
import { SeriesCard } from '~/components/browse/Cards'
import { CoverGrid } from '~/components/browse/CoverGrid'
import { type SortValue, SortMenu } from '~/components/browse/SortMenu'
import { ScreenHeader } from '~/components/Screen'
import { Text } from '~/components/ui'
import { count } from '~/lib/format'

type Props = {
	/** The sort it opens with: Home's "New series" opens it newest first. */
	initialSort?: SortValue
	backTo: Href
	backLabel: string
}

/** Every series in every library, as a cover grid: A–Z or newest first. */
export default function AllSeriesScreen({ initialSort = 'name', backTo, backLabel }: Props) {
	const [sort, setSort] = useState(initialSort)
	// Totals of every library the user can see (the list pages have no count of their own)
	const libraries = useLibrariesList()
	const series = useSeriesListInfinite(
		{ sort: sort === 'name' ? SeriesSort.Name : SeriesSort.Added, descending: sort === 'added', limit: 60 },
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
					title="Series"
					backTo={backTo}
					backLabel={backLabel}
					subtitle={libraries.data ? count(libraries.data.reduce((sum, library) => sum + (library.seriesCount ?? 0), 0), 'series', 'series') : ' '}
					actions={<SortMenu value={sort} onChange={setSort} />}
				/>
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
