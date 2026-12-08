import { useLocalSearchParams } from 'expo-router'
import { useState } from 'react'
import { View } from 'react-native'

import { SeriesSort, useLibrariesGet, useSeriesListInfinite } from '~/api/generated'
import { SeriesCard } from '~/components/browse/Cards'
import { CoverGrid } from '~/components/browse/CoverGrid'
import { ScreenHeader } from '~/components/Screen'
import { Segmented } from '~/components/Segmented'
import { Text } from '~/components/ui'
import { count } from '~/lib/format'

const sortOptions = [
	{ value: 'name', label: 'A–Z' },
	{ value: 'added', label: 'Newest' },
] as const

/** One library's series as a cover grid. */
export default function LibraryScreen() {
	const { libraryId } = useLocalSearchParams<{ libraryId: string }>()
	const library = useLibrariesGet(libraryId)
	const [sort, setSort] = useState<'name' | 'added'>('name')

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
				<View className="gap-3">
					<ScreenHeader title={library.data?.name ?? ''} backTo="/library/libraries" backLabel="Libraries" />
					<View className="flex-row flex-wrap items-center justify-between gap-3">
						<Text className="text-foreground-muted">{library.data ? count(library.data.seriesCount, 'series', 'series') : ' '}</Text>
						<View className="w-48">
							<Segmented options={sortOptions} value={sort} onChange={setSort} />
						</View>
					</View>
				</View>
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
