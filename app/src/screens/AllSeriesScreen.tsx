import type { Href } from 'expo-router'
import { useState } from 'react'
import { View } from 'react-native'

import { SeriesSort, useSeriesListInfinite } from '~/api/generated'
import { SeriesCard } from '~/components/browse/Cards'
import { CoverGrid } from '~/components/browse/CoverGrid'
import { ScreenHeader } from '~/components/Screen'
import { Segmented } from '~/components/Segmented'
import { Text } from '~/components/ui'

const sortOptions = [
	{ value: 'name', label: 'A–Z' },
	{ value: 'added', label: 'Newest' },
] as const

type Props = {
	/** The sort it opens with: Home's "New series" opens it newest first. */
	initialSort?: 'name' | 'added'
	backTo: Href
	backLabel: string
}

/** Every series in every library, as a cover grid: A–Z or newest first. */
export default function AllSeriesScreen({ initialSort = 'name', backTo, backLabel }: Props) {
	const [sort, setSort] = useState(initialSort)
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
				<View className="gap-3">
					<ScreenHeader title="Series" backTo={backTo} backLabel={backLabel} />
					<View className="w-48 self-end">
						<Segmented options={sortOptions} value={sort} onChange={setSort} />
					</View>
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
