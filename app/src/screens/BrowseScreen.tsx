import { router } from 'expo-router'
import { BookCopy, Heart, Layers, LibraryBig, ListOrdered } from 'lucide-react-native'
import { View } from 'react-native'

import { SeriesSort, useSeriesListInfinite } from '~/api/generated'
import { SeriesCard } from '~/components/browse/Cards'
import { CoverGrid } from '~/components/browse/CoverGrid'
import { ListGroup, ListRow } from '~/components/List'
import { ScreenHeader } from '~/components/Screen'
import { Text } from '~/components/ui'

/** Library tab: a list of ways in (books, favorites, libraries, series, lists), then every series, newest first. */
export default function BrowseScreen() {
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
			header={
				<View className="gap-6">
					<ScreenHeader title="Library" />
					<ListGroup plain>
						<ListRow label="Books" icon={BookCopy} onPress={() => router.push('/library/books')} />
						<ListRow label="Favorites" icon={Heart} onPress={() => router.push('/library/favorites')} />
						<ListRow label="Libraries" icon={LibraryBig} onPress={() => router.push('/library/libraries')} />
						<ListRow label="Series" icon={Layers} onPress={() => router.push('/library/series')} />
						<ListRow label="Lists" icon={ListOrdered} onPress={() => router.push('/library/lists')} />
					</ListGroup>
					<Text className="text-2xl font-extrabold desktop:text-xl">Recently added series</Text>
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
