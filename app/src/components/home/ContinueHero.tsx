import { LinearGradient } from 'expo-linear-gradient'
import { router } from 'expo-router'
import { useRef, useState } from 'react'
import { FlatList, type NativeScrollEvent, type NativeSyntheticEvent, Platform, Pressable, StyleSheet, View } from 'react-native'

import type { BookDto } from '~/api/generated'
import { Cover, readingPercentage } from '~/components/browse/Cover'
import { Text } from '~/components/ui'
import { timeAgo } from '~/lib/format'
import { cn } from '~/lib/utils'

const gap = 24

const web = Platform.OS === 'web'
/** Web: how long the list must be still before it counts as "stopped" (no momentum-end event there). */
const settleDelay = 120
/** Web: a swipe this far (px) from the resting cover moves to the next one, even if it's not halfway. */
const flick = 40

/**
 * Home's top: the books being read as big covers, one centred with its neighbours peeking in from the
 * sides; swiped through one at a time. Tapping a cover continues reading. `onActive` tells Home which
 * book is in the middle (its cover is the page's backdrop).
 */
export function ContinueHero({ books, onActive }: { books: BookDto[]; onActive: (book: BookDto) => void }) {
	const [width, setWidth] = useState(0)
	const [index, setIndex] = useState(0)
	const list = useRef<FlatList<BookDto>>(null)
	// Web: where the list is, whether a finger is on it, and the pending "stopped" check
	const offset = useRef(0)
	const touching = useRef(false)
	// The cover the list last came to rest on: a push away from it of `flick` moves one cover
	const anchor = useRef(0)
	const settleTimer = useRef<ReturnType<typeof setTimeout>>(undefined)
	if (books.length === 0) {
		return null
	}

	// About 70% of a phone's width, like a book held up; capped on wide screens
	const cardWidth = Math.min(Math.round(width * 0.7), 320)
	const side = (width - cardWidth) / 2
	const step = cardWidth + gap
	const nearest = (x: number) => Math.max(0, Math.min(books.length - 1, Math.round(x / step)))
	// Only once the list has stopped: changing the dimming and backdrop mid-swipe makes it stutter
	const select = (next: number) => {
		if (next !== index) {
			setIndex(next)
			onActive(books[next])
		}
	}

	// Web: browsers' scroll snapping isn't dependable (it depends on the browser and the input), so once
	// the list stops, slide the nearest cover into the middle ourselves. Native snaps with snapToInterval.
	const settle = () => {
		if (touching.current) {
			return
		}
		const moved = offset.current - anchor.current * step
		let target = nearest(offset.current)
		if (target === anchor.current && Math.abs(moved) > flick) {
			target = Math.max(0, Math.min(books.length - 1, anchor.current + Math.sign(moved)))
		}
		anchor.current = target
		if (Math.abs(offset.current - target * step) > 1) {
			list.current?.scrollToOffset({ offset: target * step, animated: true })
		}
		select(target)
	}
	const onScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
		offset.current = event.nativeEvent.contentOffset.x
		if (web) {
			clearTimeout(settleTimer.current)
			settleTimer.current = setTimeout(settle, settleDelay)
		}
	}
	const onTouchEnd = () => {
		touching.current = false
		clearTimeout(settleTimer.current)
		settleTimer.current = setTimeout(settle, settleDelay)
	}

	return (
		// Full width (out of the page's padding), so the neighbours come in from the screen's edges
		<View className="-mx-4 gap-5 tablet:-mx-6" onLayout={(event) => setWidth(event.nativeEvent.layout.width)} aria-label="Continue reading">
			{width > 0 && (
				<FlatList
					horizontal
					data={books}
					ref={list}
					keyExtractor={(book) => book.id!}
					renderItem={({ item, index: at }) => <HeroCard book={item} width={cardWidth} active={at === index} />}
					ItemSeparatorComponent={() => <View style={{ width: gap }} />}
					contentContainerStyle={{ paddingHorizontal: side }}
					showsHorizontalScrollIndicator={false}
					snapToInterval={step}
					decelerationRate="fast"
					onScroll={onScroll}
					scrollEventThrottle={32}
					onMomentumScrollEnd={(event) => select(nearest(event.nativeEvent.contentOffset.x))}
					onTouchStart={web ? () => (touching.current = true) : undefined}
					onTouchEnd={web ? onTouchEnd : undefined}
					onTouchCancel={web ? onTouchEnd : undefined}
				/>
			)}
			{books.length > 1 && (
				<View className="flex-row justify-center gap-2" aria-hidden>
					{books.map((book, dot) => (
						<View key={book.id} className={cn('h-2 rounded-full', dot === index ? 'w-6 bg-foreground' : 'w-2 bg-foreground-muted opacity-50')} />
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
			style={{ width }}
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
