import { LinearGradient } from 'expo-linear-gradient'
import { router } from 'expo-router'
import { useEffect, useRef, useState } from 'react'
import { Platform, ScrollView, StyleSheet, View } from 'react-native'
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler'
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated'
import { scheduleOnRN } from 'react-native-worklets'

import { TVFocusArea } from '~/components/TVFocusArea'
import type { BookDto } from '~/api/generated'
import { Cover, readingPercentage } from '~/components/browse/Cover'
import { Text } from '~/components/ui'
import { timeAgo } from '~/lib/format'
import { TVFirstFocus } from '~/lib/tvFirstFocus'
import { remSize, tv } from '~/lib/tvScale'
import { useBrowseHref } from '~/lib/useBrowseHref'
import { useDesktopLayout } from '~/lib/useDesktopLayout'
import { cn } from '~/lib/utils'
import { Pressable } from '~/components/ui/pressable'

const gap = 24
/** Desktop: the page's left padding, so the first cover lines up with the rows below. */
const desktopPadding = 20
/** A swipe this far (px), or this fast (px/s), moves one cover; anything less springs back. */
const swipeDistance = 40
const swipeVelocity = 500
/** Past the first or last cover the row only follows the finger this much, so it feels like an edge. */
const edgeResistance = 0.3

/**
 * Home's top: the books being read as big covers, one centred with its neighbours peeking in from the
 * sides. A pager: each swipe moves exactly one cover, however hard. Tapping a cover continues reading; tapping
 * its title opens the book's page.
 * `onActive` tells Home which book is in the middle (its cover is the page's backdrop).
 */
export function ContinueHero({ books, onActive }: { books: BookDto[]; onActive: (book: BookDto) => void }) {
	const desktop = useDesktopLayout()
	const href = useBrowseHref()
	const [width, setWidth] = useState(0)
	const [index, setIndex] = useState(0)
	// The row's position: shared values, so it follows the finger without re-rendering
	const indexValue = useSharedValue(0)
	const x = useSharedValue(0)
	const start = useSharedValue(0)
	const dragging = useSharedValue(false)
	// The drag's last distance and speed: the end event doesn't carry them when the drag was cancelled
	const moved = useSharedValue({ translation: 0, velocity: 0 })
	const stepValue = useSharedValue(0)
	// On the web a click also fires when a drag ends over a cover: ignore taps right after a swipe
	const swipedAt = useRef(0)

	const count = books.length
	// About 70% of a phone's width, like a book held up; capped on wide screens.
	// Desktop: smaller, and the current book on the left in line with the page (not centred)
	const cardWidth = desktop ? 220 : Math.min(Math.round(width * 0.7), 320)
	const side = desktop ? desktopPadding : (width - cardWidth) / 2
	const step = cardWidth + gap
	// After render: writing a shared value while rendering makes Reanimated warn
	useEffect(() => {
		stepValue.value = step
	}, [step, stepValue])

	const settled = (next: number) => {
		swipedAt.current = Date.now()
		if (next !== index) {
			setIndex(next)
			onActive(books[next])
		}
	}

	/** The drag is over: move one cover in the swipe's direction (or spring back) and slide it into place. */
	const finish = () => {
		'worklet'
		if (!dragging.value) {
			return
		}
		dragging.value = false
		let direction = 0
		const { translation, velocity } = moved.value
		if (translation < -swipeDistance || velocity < -swipeVelocity) {
			direction = 1
		} else if (translation > swipeDistance || velocity > swipeVelocity) {
			direction = -1
		}
		const next = Math.max(0, Math.min(count - 1, indexValue.value + direction))
		indexValue.value = next
		x.value = withTiming(-next * stepValue.value, { duration: 280, easing: Easing.out(Easing.cubic) })
		scheduleOnRN(settled, next)
	}

	const swiping = () => {
		swipedAt.current = Date.now()
	}

	const pan = usePanGesture({
		// Only sideways drags: up and down still scrolls the page
		activeOffsetX: [-10, 10],
		failOffsetY: [-10, 10],
		// Web: let the browser keep vertical scrolling (the default, none, blocks it on the hero).
		// @ts-expect-error Not in the config's public type, but the web handler reads it from there
		touchAction: 'pan-y',
		onActivate: () => {
			'worklet'
			start.value = x.value
			dragging.value = true
			scheduleOnRN(swiping)
		},
		onUpdate: (event) => {
			'worklet'
			const min = -(count - 1) * stepValue.value
			moved.value = { translation: event.translationX, velocity: event.velocityX }
			let next = start.value + event.translationX
			if (next > 0) {
				next *= edgeResistance
			} else if (next < min) {
				next = min + (next - min) * edgeResistance
			}
			x.value = next
		},
		// Also runs when the drag is cancelled (onDeactivate doesn't)
		onFinalize: finish,
	})

	const rowStyle = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }))

	if (count === 0) {
		return null
	}

	if (Platform.isTV) {
		// TV: the covers in a row from the left, in line with the page; the remote moves along them and the row
		// scrolls with it. The book the remote is on is the page's backdrop
		const tvSide = 1.5 * remSize
		return (
			<View className="-mx-6" aria-label="Continue reading">
				{/* One focus area the width of the screen: Up/Down reach the row from anywhere (see CoverRow) */}
				<TVFocusArea>
					<ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: tv(gap), paddingHorizontal: tvSide, paddingVertical: tv(12) }}>
						{books.map((book, at) => (
							// The page opens with the remote on the first book
							<TVFirstFocus key={book.id} when={at === 0}>
								<HeroCard book={book} width={tv(220)} active compact onFocus={() => onActive(book)} onPress={() => router.push(`/read/${book.id}`)} />
							</TVFirstFocus>
						))}
					</ScrollView>
				</TVFocusArea>
			</View>
		)
	}

	return (
		// Full width (out of the page's padding), so the neighbours come in from the screen's edges
		<View className="-mx-5 gap-5 tablet:-mx-6 desktop:-mx-5 desktop:gap-3" onLayout={(event) => setWidth(event.nativeEvent.layout.width)} aria-label="Continue reading">
			{width > 0 && (
				<GestureDetector gesture={pan}>
					{/* Clips the covers off-screen; a little room top and bottom for the covers' shadow */}
					<View className="overflow-hidden py-2">
						<Animated.View style={[{ flexDirection: 'row', gap, paddingLeft: side }, rowStyle]}>
							{books.map((book, at) => (
								<HeroCard
									key={book.id}
									book={book}
									width={cardWidth}
									// Desktop: the covers to the right aren't dimmed (they're plainly in view, not peeking in)
									active={desktop || at === index}
									compact={desktop}
									onPress={() => {
										if (Date.now() - swipedAt.current > 300) {
											router.push(`/read/${book.id}`)
										}
									}}
									onTitlePress={() => {
										if (Date.now() - swipedAt.current > 300) {
											router.push(href.book(book.id!))
										}
									}}
								/>
							))}
						</Animated.View>
					</View>
				</GestureDetector>
			)}
			{count > 1 && (
				<View className={cn('flex-row gap-2', desktop ? 'px-5' : 'justify-center')} aria-hidden>
					{books.map((book, dot) => (
						<View key={book.id} className={cn('h-2 rounded-full', dot === index ? 'w-6 bg-foreground' : 'w-2 bg-foreground-muted opacity-50')} />
					))}
				</View>
			)}
		</View>
	)
}

/** A big cover with the title, where you are and a progress bar over a dark fade at its bottom. */
function HeroCard({
	book,
	width,
	active,
	compact,
	onPress,
	onTitlePress,
	onFocus,
}: {
	book: BookDto
	width: number
	active: boolean
	compact?: boolean
	onPress: () => void
	/** The title as a link of its own (to the book's page); without it the title is plain text. */
	onTitlePress?: () => void
	onFocus?: () => void
}) {
	const progress = readingPercentage(book.progress) ?? 0
	const where = book.kind === 'Epub' ? `${Math.round(progress)}% read` : `Page ${book.progress?.page ?? 1} of ${book.pageCount}`

	return (
		<Pressable
			onPress={onPress}
			onFocus={onFocus}
			// TV: the cover itself lights up while the remote is on it
			tvFocus="self"
			role="link"
			aria-label={`Continue ${book.title}`}
			style={{ width }}
			// The neighbours are dimmed, so the middle one reads as the current book
			className={cn('web:hover:opacity-95', !active && 'opacity-60')}
		>
			<Cover thumbnail={book.thumbnail} title={book.title ?? ''} detail />
			{/* Same corners as the cover under it (they scale with its width) */}
			{/* Only the title takes taps (box-none): the rest of the cover stays the cover's */}
			<View className="squircle absolute inset-0 justify-end overflow-hidden" style={{ borderRadius: Math.round(width * 0.12) }} pointerEvents="box-none">
				<LinearGradient colors={['rgba(0,0,0,0)', 'rgba(0,0,0,0.85)']} style={[StyleSheet.absoluteFill, { top: '45%' }]} pointerEvents="none" />
				{/* Compact (desktop): smaller text and padding for the smaller cover */}
				<View className={cn('gap-1.5', compact ? 'p-3' : 'p-4')} pointerEvents="box-none">
					<Text
						role={onTitlePress ? 'link' : undefined}
						onPress={onTitlePress}
						className={cn('self-start font-bold text-white', compact ? 'text-base' : 'text-xl', onTitlePress && 'web:hover:underline')}
						numberOfLines={2}
					>
						{book.title}
					</Text>
					<View className="flex-row justify-between gap-2" pointerEvents="none">
						<Text size="sm" className="text-white/80">
							{where}
						</Text>
						<Text size="sm" className="shrink text-white/80" numberOfLines={1}>
							{timeAgo(book.progress?.lastReadAt)}
						</Text>
					</View>
					<View className="h-1 overflow-hidden rounded-full bg-white/25" pointerEvents="none">
						<View className="h-full rounded-full bg-fill-brand" style={{ width: `${Math.max(3, progress)}%` }} />
					</View>
				</View>
			</View>
		</Pressable>
	)
}
