import { Image } from 'expo-image'
import { router } from 'expo-router'
import { ChevronRight, X } from 'lucide-react-native'
import { useEffect, useMemo, useRef, useState } from 'react'
import { PanResponder, Platform, Pressable, useWindowDimensions, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import type { BookDetailDto, PageDto } from '~/api/generated'
import { useBooksNeighbors } from '~/api/generated'
import { PageSlider } from '~/components/reader/PageSlider'
import { Button, Icon, Text } from '~/components/ui'
import { useReadingProgress } from '~/hooks/useReadingProgress'

/** Pages fetched ahead of the current one (spec 4.3). */
const preload = 3

type Props = {
	book: BookDetailDto
	pages: PageDto[]
	startPage: number
	onClose: () => void
}

/**
 * Paged reader for CBZ, CBR, image folders and PDF (spec 4.3). Turn pages by tapping the sides, swiping,
 * the slider or the keyboard; tap the middle for the bars. Manga reads right to left.
 */
export function ImageReader({ book, pages, startPage, onClose }: Props) {
	const { width } = useWindowDimensions()
	const insets = useSafeAreaInsets()
	const rtl = book.libraryType === 'Manga'
	const pageCount = pages.length

	const [page, setPage] = useState(startPage)
	const [showBars, setShowBars] = useState(false)
	const [atEnd, setAtEnd] = useState(false)
	const { touch } = useReadingProgress(book.id!, page, startPage)

	// Kept in a ref so the keyboard and swipe handlers (created once) always see the current page
	const state = useRef({ page, atEnd })
	state.current = { page, atEnd }

	const goTo = (target: number) => {
		touch()
		setAtEnd(false)
		setPage(Math.min(pageCount, Math.max(1, target)))
	}
	const next = () => {
		touch()
		if (state.current.page >= pageCount) {
			// Past the last page: the end screen (next book / close)
			setAtEnd(true)
			setShowBars(false)
		} else {
			goTo(state.current.page + 1)
		}
	}
	const previous = () => {
		if (state.current.atEnd) {
			setAtEnd(false)
		} else {
			goTo(state.current.page - 1)
		}
	}
	const actions = useRef({ next, previous, onClose })
	actions.current = { next, previous, onClose }

	// Fetch the next pages ahead, so turning feels instant
	useEffect(() => {
		const ahead = pages.slice(page, page + preload).map((item) => item.url!)
		if (ahead.length) {
			Image.prefetch(ahead)
		}
	}, [page, pages])

	// Keyboard on the web: arrows follow the reading direction, space = next, esc = close (spec 4.2)
	useEffect(() => {
		if (Platform.OS !== 'web') {
			return
		}
		const onKey = (event: KeyboardEvent) => {
			const forward = rtl ? 'ArrowLeft' : 'ArrowRight'
			const back = rtl ? 'ArrowRight' : 'ArrowLeft'
			if (event.key === forward || event.key === ' ' || event.key === 'PageDown') {
				actions.current.next()
			} else if (event.key === back || event.key === 'PageUp') {
				actions.current.previous()
			} else if (event.key === 'Escape') {
				actions.current.onClose()
			} else {
				return
			}
			event.preventDefault()
		}
		window.addEventListener('keydown', onKey)
		return () => window.removeEventListener('keydown', onKey)
	}, [rtl])

	// Horizontal swipe: towards the reading direction = next page.
	// On the web the release of a swipe also fires a tap; lastSwipe lets the tap handler ignore it.
	const lastSwipe = useRef(0)
	const swipe = useMemo(
		() =>
			PanResponder.create({
				onMoveShouldSetPanResponderCapture: (_event, gesture) => Math.abs(gesture.dx) > 12 && Math.abs(gesture.dx) > Math.abs(gesture.dy) * 1.5,
				onPanResponderRelease: (_event, gesture) => {
					lastSwipe.current = Date.now()
					if (Math.abs(gesture.dx) < 50) {
						return
					}
					const swipedLeft = gesture.dx < 0
					if (swipedLeft !== rtl) {
						actions.current.next()
					} else {
						actions.current.previous()
					}
				},
			}),
		[rtl],
	)

	// Tap zones: outer 30% turn pages (mirrored for right-to-left), the middle shows/hides the bars
	const onTap = (pageX: number) => {
		if (Date.now() - lastSwipe.current < 400) {
			return
		}
		const fraction = pageX / width
		if (fraction > 0.3 && fraction < 0.7) {
			setShowBars((shown) => !shown)
			return
		}
		const tappedRight = fraction >= 0.7
		if (tappedRight !== rtl) {
			next()
		} else {
			previous()
		}
	}

	const current = pages[page - 1]

	return (
		<View className="flex-1 bg-black" {...swipe.panHandlers}>
			<Pressable className="flex-1" onPress={(event) => onTap(event.nativeEvent.pageX)} aria-label={`Page ${page} of ${pageCount}`}>
				{/* No pointer events on the image: on the web, dragging an <img> would start a native image drag instead of a swipe */}
				<View className="flex-1" pointerEvents="none">
					<Image
						source={{ uri: current.url! }}
						contentFit="contain"
						// Show the previous page until the next one is ready, instead of a black flash
						transition={0}
						cachePolicy="memory-disk"
						style={{ flex: 1 }}
						accessibilityIgnoresInvertColors
					/>
				</View>
			</Pressable>

			{atEnd && <EndOfBook book={book} onClose={onClose} />}

			{showBars && !atEnd && (
				<>
					<View className="absolute inset-x-0 top-0 flex-row items-center gap-2 bg-black/75 px-2 pb-2" style={{ paddingTop: insets.top + 8 }}>
						<Pressable onPress={onClose} className="h-11 w-11 items-center justify-center" aria-label="Close reader" role="button">
							<Icon as={X} size={24} className="text-white" />
						</Pressable>
						<View className="flex-1">
							<Text className="font-semibold text-white" numberOfLines={1}>
								{book.title}
							</Text>
							<Text size="sm" className="text-white/70" numberOfLines={1}>
								{book.seriesName}
							</Text>
						</View>
					</View>
					<View className="absolute inset-x-0 bottom-0 bg-black/75 px-4 pt-2" style={{ paddingBottom: insets.bottom + 8 }}>
						<PageSlider page={page} pageCount={pageCount} rtl={rtl} onChange={goTo} />
					</View>
				</>
			)}
		</View>
	)
}

/** After the last page: go on with the next book in the series, or close. */
function EndOfBook({ book, onClose }: { book: BookDetailDto; onClose: () => void }) {
	const neighbors = useBooksNeighbors(book.id!)
	const nextBook = neighbors.data?.next

	return (
		<View className="absolute inset-0 items-center justify-center gap-6 bg-black/90 p-6">
			<View className="items-center gap-1">
				<Text className="text-white/70">You finished</Text>
				<Text size="xl" className="text-center font-bold text-white">
					{book.title}
				</Text>
			</View>
			{nextBook && (
				<Button variant="brand" onPress={() => router.replace(`/read/${nextBook.id}`)} className="flex-row gap-2">
					<Text numberOfLines={1}>Next: {nextBook.title}</Text>
					<Icon as={ChevronRight} size={18} className="text-white" />
				</Button>
			)}
			<Button variant="outline" onPress={onClose}>
				<Text>Close</Text>
			</Button>
		</View>
	)
}
