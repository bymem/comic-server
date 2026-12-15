import { Image } from 'expo-image'
import { LinearGradient } from 'expo-linear-gradient'
import { useState } from 'react'
import { StyleSheet, View } from 'react-native'

import type { ThumbnailDto } from '~/api/generated'
import { Cover } from '~/components/browse/Cover'
import { Text } from '~/components/ui'
import { imageSource } from '~/lib/server'
import { Pressable } from '~/components/ui/pressable'

/** Card height; the covers are a bit taller and run off its bottom edge. */
const cardHeight = 150
const coverHeight = 130
const coverWidth = (coverHeight * 2) / 3
/** Covers shown per card at most. */
export const maxCardCovers = 5

export type CardCover = { key: string; title: string; thumbnail?: ThumbnailDto | null }

/**
 * A wide card for a collection (a library, a list): its first covers spread across a blurred backdrop of
 * the first one, the name over them. Without covers it's a plain card with the name.
 */
export function CoverCard({ title, covers, onPress }: { title: string; covers: CardCover[]; onPress: () => void }) {
	const [width, setWidth] = useState(0)
	const items = covers.slice(0, maxCardCovers)
	// Spread the covers over the card's width; they overlap when there are more than fit side by side
	const inner = width - 32
	const step = items.length > 1 ? Math.min(coverWidth + 12, (inner - coverWidth) / (items.length - 1)) : 0
	const backdrop = items.find((item) => item.thumbnail?.url)?.thumbnail?.url

	return (
		<Pressable
			onPress={onPress}
			onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
			role="button"
			aria-label={title}
			className="squircle overflow-hidden rounded-[20px] bg-background-surface web:hover:opacity-90"
			style={{ height: cardHeight }}
		>
			{backdrop && (
				<>
					<Image source={imageSource(backdrop)} blurRadius={50} contentFit="cover" style={StyleSheet.absoluteFill} />
					<View className="absolute inset-0 bg-black/40" />
				</>
			)}
			{width > 0 &&
				items.map((item, index) => (
					// Bottoms line up below the card's edge, so taller covers reach higher (each keeps its own shape)
					<View key={item.key} style={{ position: 'absolute', left: 16 + index * step, bottom: cardHeight - 28 - coverHeight, width: coverWidth }}>
						<Cover thumbnail={item.thumbnail} title={item.title} natural />
					</View>
				))}
			{/* Darkens the bottom so the name reads over any cover */}
			<LinearGradient colors={['rgba(0,0,0,0)', 'rgba(0,0,0,0.7)']} style={[StyleSheet.absoluteFill, { top: '50%' }]} />
			<Text className="absolute bottom-4 left-5 right-5 text-3xl font-extrabold text-white desktop:text-xl" numberOfLines={1}>
				{title}
			</Text>
		</Pressable>
	)
}
