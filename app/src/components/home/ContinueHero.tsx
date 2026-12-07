import { LinearGradient } from 'expo-linear-gradient'
import { router } from 'expo-router'
import { useState } from 'react'
import { FlatList, Platform, Pressable, StyleSheet, View, type ViewStyle } from 'react-native'

import type { BookDto } from '~/api/generated'
import { Cover, readingPercentage } from '~/components/browse/Cover'
import { Text } from '~/components/ui'
import { timeAgo } from '~/lib/format'
import { cn } from '~/lib/utils'

const gap = 16

// The web ignores snapToInterval: there the browser's own scroll snapping centres a card instead
const webSnap = Platform.OS === 'web' ? ({ scrollSnapType: 'x mandatory' } as ViewStyle) : undefined
const webSnapCard = Platform.OS === 'web' ? ({ scrollSnapAlign: 'center' } as ViewStyle) : undefined

/**
 * Home's top: the books being read as big covers, one centred with its neighbours peeking in from the
 * sides; swiped through one at a time. Tapping a cover continues reading. `onActive` tells Home which
 * book is in the middle (its cover is the page's backdrop).
 */
export function ContinueHero({ books, onActive }: { books: BookDto[]; onActive: (book: BookDto) => void }) {
	const [width, setWidth] = useState(0)
	const [index, setIndex] = useState(0)
	if (books.length === 0) {
		return null
	}

	// About 70% of a phone's width, like a book held up; capped on wide screens
	const cardWidth = Math.min(Math.round(width * 0.7), 320)
	const side = (width - cardWidth) / 2
	const select = (next: number) => {
		const clamped = Math.max(0, Math.min(books.length - 1, next))
		if (clamped !== index) {
			setIndex(clamped)
			onActive(books[clamped])
		}
	}

	return (
		// Full width (out of the page's padding), so the neighbours come in from the screen's edges
		<View className="-mx-4 gap-4 tablet:-mx-6" onLayout={(event) => setWidth(event.nativeEvent.layout.width)} aria-label="Continue reading">
			{width > 0 && (
				<FlatList
					horizontal
					data={books}
					keyExtractor={(book) => book.id!}
					renderItem={({ item, index: at }) => <HeroCard book={item} width={cardWidth} active={at === index} />}
					ItemSeparatorComponent={() => <View style={{ width: gap }} />}
					style={webSnap}
					contentContainerStyle={{ paddingHorizontal: side }}
					showsHorizontalScrollIndicator={false}
					snapToInterval={cardWidth + gap}
					decelerationRate="fast"
					onScroll={(event) => select(Math.round(event.nativeEvent.contentOffset.x / (cardWidth + gap)))}
					scrollEventThrottle={64}
				/>
			)}
			{books.length > 1 && (
				<View className="flex-row justify-center gap-1.5" aria-hidden>
					{books.map((book, dot) => (
						<View key={book.id} className={cn('h-1.5 rounded-full', dot === index ? 'w-5 bg-foreground' : 'w-1.5 bg-foreground-muted opacity-50')} />
					))}
				</View>
			)}
		</View>
	)
}

/** A big cover with the title, where you are and a progress bar over a dark fade at its bottom. */
function HeroCard({ book, width, active }: { book: BookDto; width: number; active: boolean }) {
	const progress = readingPercentage(book.progress) ?? 0
	const where = book.kind === 'Epub' ? `${Math.round(progress)}% read` : `Page ${book.progress?.page ?? 1} of ${book.pageCount}`

	return (
		<Pressable
			onPress={() => router.push(`/read/${book.id}`)}
			role="link"
			aria-label={`Continue ${book.title}`}
			style={[{ width }, webSnapCard]}
			// The neighbours are dimmed, so the middle one reads as the current book
			className={cn('web:hover:opacity-95', !active && 'opacity-60')}
		>
			<Cover thumbnail={book.thumbnail} title={book.title ?? ''} detail />
			<View className="squircle absolute inset-0 justify-end overflow-hidden rounded-xl" pointerEvents="none">
				<LinearGradient colors={['rgba(0,0,0,0)', 'rgba(0,0,0,0.85)']} style={[StyleSheet.absoluteFill, { top: '45%' }]} />
				<View className="gap-1.5 p-4">
					<Text className="text-xl font-bold text-white" numberOfLines={2}>
						{book.title}
					</Text>
					<View className="flex-row justify-between gap-2">
						<Text size="sm" className="text-white/80">
							{where}
						</Text>
						<Text size="sm" className="shrink text-white/80" numberOfLines={1}>
							{timeAgo(book.progress?.lastReadAt)}
						</Text>
					</View>
					<View className="h-1 overflow-hidden rounded-full bg-white/25">
						<View className="h-full rounded-full bg-fill-brand" style={{ width: `${Math.max(3, progress)}%` }} />
					</View>
				</View>
			</View>
		</Pressable>
	)
}
