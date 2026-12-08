import { Image } from 'expo-image'
import { LinearGradient } from 'expo-linear-gradient'
import { type Href, router } from 'expo-router'
import { useState } from 'react'
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native'

import { errorMessage } from '~/api/fetcher'
import { type LibraryDto, SeriesSort, useLibrariesList, useSeriesList } from '~/api/generated'
import { Cover } from '~/components/browse/Cover'
import { Screen } from '~/components/Screen'
import { Text } from '~/components/ui'

/** Card height; the covers are a bit taller and run off its bottom edge. */
const cardHeight = 150
const coverHeight = 130
const coverWidth = (coverHeight * 2) / 3
/** Covers shown per card at most. */
const maxCovers = 5

/** Library → Libraries: a big card per library with its newest series' covers; each opens its series. */
export default function LibrariesScreen() {
	const libraries = useLibrariesList()

	return (
		<Screen title="Libraries" backTo="/library" backLabel="Library" onRefresh={libraries.refetch} refreshing={libraries.isRefetching}>
			{libraries.isLoading && <ActivityIndicator />}
			{libraries.isError && <Text className="text-fill-danger">{errorMessage(libraries.error)}</Text>}
			{libraries.data?.length === 0 && <Text className="text-foreground-muted">There are no libraries yet.</Text>}
			{libraries.data?.map((library) => (
				<LibraryCard key={library.id} library={library} />
			))}
		</Screen>
	)
}

/** A library as a wide card: its newest covers spread across a blurred backdrop of the newest one, the name over them. */
function LibraryCard({ library }: { library: LibraryDto }) {
	const newest = useSeriesList({ libraryId: library.id, sort: SeriesSort.Added, descending: true, limit: maxCovers })
	const items = newest.data?.items ?? []
	const [width, setWidth] = useState(0)
	// Spread the covers over the card's width; they overlap when there are more than fit side by side
	const inner = width - 32
	const step = items.length > 1 ? Math.min(coverWidth + 12, (inner - coverWidth) / (items.length - 1)) : 0

	return (
		<Pressable
			onPress={() => router.push(`/library/${library.id}` as Href)}
			onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
			role="button"
			aria-label={library.name ?? ''}
			className="squircle overflow-hidden rounded-[20px] bg-background-surface web:hover:opacity-90"
			style={{ height: cardHeight }}
		>
			{items[0]?.cover?.url && (
				<>
					<Image source={{ uri: items[0].cover.url }} blurRadius={50} contentFit="cover" style={StyleSheet.absoluteFill} />
					<View className="absolute inset-0 bg-black/40" />
				</>
			)}
			{width > 0 &&
				items.map((series, index) => (
					// Bottoms line up below the card's edge, so taller covers reach higher (each keeps its own shape)
					<View key={series.id} style={{ position: 'absolute', left: 16 + index * step, bottom: cardHeight - 28 - coverHeight, width: coverWidth }}>
						<Cover thumbnail={series.cover} title={series.name ?? ''} natural />
					</View>
				))}
			{/* Darkens the bottom so the name reads over any cover */}
			<LinearGradient colors={['rgba(0,0,0,0)', 'rgba(0,0,0,0.7)']} style={[StyleSheet.absoluteFill, { top: '50%' }]} />
			<Text className="absolute bottom-4 left-5 right-5 text-3xl font-extrabold text-white" numberOfLines={1}>
				{library.name}
			</Text>
		</Pressable>
	)
}
