import { type Href, router } from 'expo-router'
import { ActivityIndicator, Pressable, View } from 'react-native'

import { errorMessage } from '~/api/fetcher'
import { type LibraryDto, useLibrariesList, useSeriesList } from '~/api/generated'
import { Cover } from '~/components/browse/Cover'
import { Screen } from '~/components/Screen'
import { Text } from '~/components/ui'
import { count } from '~/lib/format'

/** Library tab: the libraries; each opens its series. */
export default function LibrariesScreen() {
	const libraries = useLibrariesList()

	return (
		<Screen title="Library" onRefresh={libraries.refetch} refreshing={libraries.isRefetching}>
			{libraries.isLoading && <ActivityIndicator />}
			{libraries.isError && <Text className="text-fill-danger">{errorMessage(libraries.error)}</Text>}
			{libraries.data?.length === 0 && <Text className="text-foreground-muted">There are no libraries yet.</Text>}
			{!!libraries.data?.length && (
				<View className="flex-row flex-wrap gap-4">
					{libraries.data.map((library) => (
						<LibraryCard key={library.id} library={library} />
					))}
				</View>
			)}
		</Screen>
	)
}

/** A library as a card: its three newest series' covers, fanned, over the name and counts. */
function LibraryCard({ library }: { library: LibraryDto }) {
	const newest = useSeriesList({ libraryId: library.id, sort: 'Added', descending: true, limit: 3 })
	const items = newest.data?.items ?? []
	// The newest in the middle and in front, the next two tucked behind it on either side
	const covers = [items[1], items[0], items[2]].filter((series) => !!series)

	return (
		<Pressable
			onPress={() => router.push(`/library/${library.id}` as Href)}
			role="button"
			aria-label={library.name ?? ''}
			className="squircle w-full gap-4 rounded-xl border border-edge bg-background-surface p-4 web:hover:border-edge-brand tablet:w-72"
		>
			<View className="h-32 flex-row items-end justify-center">
				{covers.map((series, index) => (
					<View
						key={series.id}
						style={{
							width: 80,
							marginLeft: index === 0 ? 0 : -24,
							zIndex: series === items[0] ? 2 : 1,
							transform: [{ scale: series === items[0] ? 1 : 0.88 }],
						}}
					>
						<Cover thumbnail={series.cover} title={series.name ?? ''} />
					</View>
				))}
			</View>
			<View className="gap-0.5">
				<Text className="font-semibold" numberOfLines={1}>
					{library.name}
				</Text>
				<Text size="sm" className="text-foreground-muted">
					{count(library.seriesCount, 'series', 'series')} · {count(library.bookCount, 'book')}
				</Text>
			</View>
		</Pressable>
	)
}
