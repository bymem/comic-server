import { useLocalSearchParams } from 'expo-router'
import { useState } from 'react'
import { SlidersHorizontal } from 'lucide-react-native'
import { View } from 'react-native'

import { SeriesSort, useLibrariesGet, useSeriesListInfinite } from '~/api/generated'
import { SeriesCard } from '~/components/browse/Cards'
import { CoverGrid } from '~/components/browse/CoverGrid'
import { MenuButton, MenuHeading, MenuItem } from '~/components/MenuButton'
import { ScreenHeader } from '~/components/Screen'
import { Icon, Text } from '~/components/ui'
import { count } from '~/lib/format'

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
				<View className="gap-4">
					{/* The title is drawn below, so the options button shares the back button's row */}
					<ScreenHeader
						title=""
						compactTitle={library.data?.name ?? ''}
						backTo="/library/libraries"
						backLabel="Libraries"
						actions={
							<MenuButton
								label="Options"
								size={44}
								menu={
									<>
										<MenuHeading>Sort by</MenuHeading>
										<MenuItem label="A–Z" checked={sort === 'name'} onPress={() => setSort('name')} />
										<MenuItem label="Newest" checked={sort === 'added'} onPress={() => setSort('added')} />
									</>
								}
							>
								<Icon as={SlidersHorizontal} size={20} className="text-foreground" />
							</MenuButton>
						}
					/>
					<View className="gap-1">
						<Text className="text-3xl font-extrabold tablet:text-4xl">{library.data?.name ?? ' '}</Text>
						<Text className="text-foreground-muted">
							{library.data ? `${count(library.data.seriesCount, 'series', 'series')} · ${count(library.data.bookCount, 'book')}` : ' '}
						</Text>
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
