import { SeriesSort, useSeriesListInfinite } from '~/api/generated'
import { SeriesCard } from '~/components/browse/Cards'
import { CoverGrid } from '~/components/browse/CoverGrid'
import { ScreenHeader } from '~/components/Screen'
import { Text } from '~/components/ui'

/** Home's "New series", in full: every series, newest first. */
export default function NewSeriesScreen() {
	const series = useSeriesListInfinite(
		{ sort: SeriesSort.Added, descending: true, limit: 60 },
		{ query: { initialPageParam: undefined, getNextPageParam: (page) => page.nextCursor ?? undefined } },
	)
	const items = series.data?.pages.flatMap((page) => page.items ?? []) ?? []

	return (
		<CoverGrid
			items={items}
			keyOf={(item) => item.id!}
			renderItem={(item) => <SeriesCard series={item} />}
			header={<ScreenHeader title="New series" backTo="/" backLabel="Home" />}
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
