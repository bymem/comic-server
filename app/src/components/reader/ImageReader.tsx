import { useQueryClient } from '@tanstack/react-query'
import { Image } from 'expo-image'
import { router } from 'expo-router'
import { LinearGradient } from 'expo-linear-gradient'
import { Bookmark, BookmarkCheck, ChevronRight, List, Settings2, X } from 'lucide-react-native'
import { useColorScheme } from 'nativewind'
import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react'
import { Platform, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native'
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import type { BookDetailDto, PageDto, ReaderSettingsDto } from '~/api/generated'
import { bookmarksCreate, bookmarksDelete, getBookmarksListQueryKey, useBookmarksList, useBooksNeighbors } from '~/api/generated'
import { OptionsMenu } from '~/components/browse/SortMenu'
import { MenuItem } from '~/components/MenuButton'
import { BookmarksPanel } from '~/components/reader/BookmarksPanel'
import { buildSpreads, spreadIndexOf } from '~/components/reader/layout'
import { type PagedHandle, PagedView } from '~/components/reader/PagedView'
import { PageSlider } from '~/components/reader/PageSlider'
import { PageStrip } from '~/components/reader/PageStrip'
import { ReaderSheet } from '~/components/reader/ReaderSheet'
import { SettingsPanel } from '~/components/reader/SettingsPanel'
import { type VerticalHandle, VerticalView } from '~/components/reader/VerticalView'
import { RoundButton } from '~/components/RoundButton'
import { Button, Icon, Text } from '~/components/ui'
import { useReadingProgress } from '~/hooks/useReadingProgress'

/** Pages fetched ahead of the current one (spec 4.3). */
const preload = 3

/** Spreads need a landscape screen at least this wide (iPad landscape, desktop). */
const spreadMinWidth = 900

type Props = {
	book: BookDetailDto
	pages: PageDto[]
	startPage: number
	settings: ReaderSettingsDto
	onSettingsChange: (patch: Partial<ReaderSettingsDto>) => void
	onClose: () => void
}

/**
 * The image reader for CBZ, CBR, image folders and PDF (spec 4.2–4.3): paged (single pages or spreads,
 * three fit modes, zoom) or vertical scrolling. Keyboard on the web: arrows follow the reading direction,
 * space = next, esc = close.
 */
export function ImageReader({ book, pages, startPage, settings, onSettingsChange, onClose }: Props) {
	const screen = useWindowDimensions()
	const insets = useSafeAreaInsets()
	// The theme's background (global.css --background) as channels, for the fades behind the controls
	const dark = useColorScheme().colorScheme === 'dark'
	const backdrop = dark ? '11, 9, 10' : '255, 255, 255'
	const queryClient = useQueryClient()
	const vertical = settings.mode === 'Vertical'
	const rtl = !vertical && settings.direction === 'RightToLeft'
	const wideScreen = screen.width > screen.height && screen.width >= spreadMinWidth
	const pageCount = pages.length

	const spreads = useMemo(() => buildSpreads(pages, !vertical && !!settings.spreads && wideScreen), [pages, vertical, settings.spreads, wideScreen])

	const spreadPages = useMemo(() => spreads.map((spread) => spread.map((number) => pages[number - 1])), [spreads, pages])

	// `page` = first page shown; with a spread the second one is shown too
	const [page, setPage] = useState(startPage)
	const [fromEnd, setFromEnd] = useState(false)
	const [showBars, setShowBars] = useState(false)
	const [atEnd, setAtEnd] = useState(false)
	// The page the scrubber is being dragged to: the strip and labels follow it, the page jumps on release
	const [scrubPage, setScrubPage] = useState<number | null>(null)
	const [sheet, setSheet] = useState<'settings' | 'bookmarks' | null>(null)

	const spreadIndex = spreadIndexOf(spreads, page)
	const shown = vertical ? [page] : spreads[spreadIndex]
	// Progress counts the furthest page on screen
	const progressPage = Math.max(...shown)
	const [startProgressPage] = useState(progressPage)
	const { touch } = useReadingProgress(book.id!, progressPage, startProgressPage)

	const paged = useRef<PagedHandle>(null)
	const scroller = useRef<VerticalHandle>(null)

	const goTo = (target: number) => {
		touch()
		setAtEnd(false)
		setFromEnd(false)
		const clamped = Math.min(pageCount, Math.max(1, target))
		setPage(clamped)
		scroller.current?.goTo(clamped)
	}
	const nextSpread = () => {
		touch()
		if (spreadIndex >= spreads.length - 1) {
			// Past the last page: the end screen (next book / close)
			setAtEnd(true)
			setShowBars(false)
		} else {
			setFromEnd(false)
			setPage(spreads[spreadIndex + 1][0])
		}
	}
	const previousSpread = () => {
		touch()
		if (atEnd) {
			setAtEnd(false)
		} else if (spreadIndex > 0) {
			setFromEnd(true)
			setPage(spreads[spreadIndex - 1][0])
		}
	}

	// Keyboard handlers are registered once; they read the latest functions from here
	const actions = useRef({ next: () => {}, previous: () => {}, close: () => {} })
	actions.current = {
		next: () => (vertical ? scroller.current?.next() : atEnd ? undefined : paged.current?.next()),
		previous: () => (vertical ? scroller.current?.previous() : atEnd ? previousSpread() : paged.current?.previous()),
		close: () => (sheet ? setSheet(null) : onClose()),
	}

	// Fetch the next pages ahead, so turning feels instant
	useEffect(() => {
		const ahead = pages.slice(progressPage, progressPage + preload * shown.length).map((item) => item.url!)
		if (ahead.length) {
			Image.prefetch(ahead)
		}
	}, [progressPage, shown.length, pages])

	useEffect(() => {
		if (Platform.OS !== 'web') {
			return
		}
		const onKey = (event: KeyboardEvent) => {
			// Typing (e.g. a bookmark label) isn't page turning
			const target = event.target as HTMLElement | null
			if (target?.tagName === 'INPUT' || target?.tagName === 'TEXTAREA') {
				if (event.key === 'Escape') {
					target.blur()
				}
				return
			}
			const forward = vertical ? 'ArrowDown' : rtl ? 'ArrowLeft' : 'ArrowRight'
			const back = vertical ? 'ArrowUp' : rtl ? 'ArrowRight' : 'ArrowLeft'
			if (event.key === forward || event.key === ' ' || event.key === 'PageDown') {
				actions.current.next()
			} else if (event.key === back || event.key === 'PageUp') {
				actions.current.previous()
			} else if (event.key === 'Escape') {
				actions.current.close()
			} else {
				return
			}
			event.preventDefault()
		}
		window.addEventListener('keydown', onKey)
		return () => window.removeEventListener('keydown', onKey)
	}, [rtl, vertical])

	// Bookmark button: marks the furthest page on screen, or removes the bookmark on a shown page
	const bookmarks = useBookmarksList(book.id!)
	const shownBookmark = bookmarks.data?.find((bookmark) => shown.includes(bookmark.page!))
	const toggleBookmark = async () => {
		if (shownBookmark) {
			await bookmarksDelete(shownBookmark.id!)
		} else {
			await bookmarksCreate(book.id!, { page: progressPage })
		}
		queryClient.invalidateQueries({ queryKey: getBookmarksListQueryKey(book.id!) })
	}

	const toggleBars = () => setShowBars((visible) => !visible)

	return (
		<View className="flex-1 bg-background">
			{vertical ? (
				<VerticalView
					ref={scroller}
					pages={pages}
					startPage={page}
					onPageChange={setPage}
					onToggleBars={toggleBars}
					onInteraction={touch}
					footer={<EndOfBook book={book} onClose={onClose} inline />}
				/>
			) : (
				<PagedView
					// A new view per layout; turning pages keeps it (it moves the pages along)
					key={`${settings.fit}-${screen.width}x${screen.height}`}
					ref={paged}
					spreads={spreadPages}
					index={spreadIndex}
					atEnd={atEnd}
					fit={settings.fit ?? 'Screen'}
					rtl={rtl}
					fromEnd={fromEnd}
					onNext={nextSpread}
					onPrevious={previousSpread}
					onToggleBars={toggleBars}
					barsShown={showBars}
					onInteraction={touch}
				/>
			)}

			{atEnd && !vertical && <EndOfBook book={book} onClose={onClose} />}

			{showBars && !atEnd && (
				<>
					{/* The page dims a little while the controls are up; taps still reach it (they hide the controls) */}
					<Animated.View entering={FadeIn.duration(180)} exiting={FadeOut.duration(180)} pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: `rgba(${backdrop}, 0.35)` }]} />

					{/* Top: close, bookmark and options over a fade, then the title */}
					<Animated.View entering={FadeIn.duration(180)} exiting={FadeOut.duration(180)} pointerEvents="box-none" style={{ position: 'absolute', top: 0, left: 0, right: 0 }}>
						<LinearGradient colors={[`rgba(${backdrop}, 0.85)`, `rgba(${backdrop}, 0)`]} pointerEvents="box-none" style={{ paddingTop: insets.top + 8, paddingBottom: 48, paddingHorizontal: 16, gap: 12 }}>
							<View className="flex-row items-center justify-between" pointerEvents="box-none">
								<RoundButton icon={X} label="Close reader" onPress={onClose} />
								<View className="flex-row gap-2">
									<RoundButton
										icon={shownBookmark ? BookmarkCheck : Bookmark}
										label={shownBookmark ? 'Remove bookmark' : 'Bookmark this page'}
										onPress={toggleBookmark}
										checked={!!shownBookmark}
									/>
									<OptionsMenu>
										<MenuItem icon={List} label="Bookmarks" onPress={() => setSheet('bookmarks')} />
										<MenuItem icon={Settings2} label="Reader settings" onPress={() => setSheet('settings')} />
									</OptionsMenu>
								</View>
							</View>
							<View pointerEvents="none">
								<Text className="text-2xl font-extrabold" numberOfLines={2}>
									{book.title}
								</Text>
								{book.seriesName && (
									<Text className="text-foreground-muted" numberOfLines={1}>
										{book.seriesName}
									</Text>
								)}
							</View>
						</LinearGradient>
					</Animated.View>

					{/* Bottom: the page strip, the position bar and where you are */}
					<Animated.View entering={FadeIn.duration(180)} exiting={FadeOut.duration(180)} pointerEvents="box-none" style={{ position: 'absolute', bottom: 0, left: 0, right: 0 }}>
						<LinearGradient colors={[`rgba(${backdrop}, 0)`, `rgba(${backdrop}, 0.85)`]} pointerEvents="box-none" style={{ paddingTop: 32, paddingBottom: insets.bottom + 12 }}>
							<PageStrip pages={pages} page={scrubPage ?? page} rtl={rtl} onPick={goTo} scrubbing={scrubPage != null} />
							<View className="px-4">
								<PageSlider page={page} pageCount={pageCount} rtl={rtl} onChange={goTo} onScrub={setScrubPage} counter={false} />
								<View className="flex-row justify-between" style={{ marginTop: -6 }}>
									<Text size="sm" className="text-foreground-muted">
										{Math.round(((scrubPage ?? progressPage) / pageCount) * 100)}%
									</Text>
									<Text size="sm" className="text-foreground-muted" style={{ fontVariant: ['tabular-nums'] }}>
										Page {scrubPage ?? page} of {pageCount}
									</Text>
								</View>
							</View>
						</LinearGradient>
					</Animated.View>
				</>
			)}

			{sheet === 'settings' && (
				<ReaderSheet title="Reader settings" onClose={() => setSheet(null)}>
					<SettingsPanel settings={settings} onChange={onSettingsChange} wideScreen={wideScreen} />
				</ReaderSheet>
			)}
			{sheet === 'bookmarks' && (
				<ReaderSheet title="Bookmarks" onClose={() => setSheet(null)}>
					<BookmarksPanel
						bookId={book.id!}
						addLabel={`Bookmark page ${progressPage}`}
						onAdd={(label) => bookmarksCreate(book.id!, { page: progressPage, label })}
						describe={(bookmark) => `Page ${bookmark.page}`}
						onOpen={(bookmark) => {
							setSheet(null)
							goTo(bookmark.page!)
						}}
					/>
				</ReaderSheet>
			)}
		</View>
	)
}

export function BarButton({ label, onPress, children }: { label: string; onPress: () => void; children: ReactNode }) {
	return (
		<Pressable onPress={onPress} className="h-11 w-11 items-center justify-center" aria-label={label} role="button">
			{children}
		</Pressable>
	)
}

/** After the last page: go on with the next book in the series, or close. Inline = below the pages (scroll mode). */
export function EndOfBook({ book, onClose, inline }: { book: BookDetailDto; onClose: () => void; inline?: boolean }) {
	const neighbors = useBooksNeighbors(book.id!)
	const nextBook = neighbors.data?.next

	return (
		<View className={inline ? 'w-full items-center gap-6 px-6 py-16' : 'absolute inset-0 items-center justify-center gap-6 bg-background p-6 opacity-95'}>
			<View className="items-center gap-1">
				<Text className="text-foreground-muted">You finished</Text>
				<Text size="xl" className="text-center font-bold">
					{book.title}
				</Text>
			</View>
			{nextBook && (
				<Button variant="brand" onPress={() => router.replace(`/read/${nextBook.id}`)} className="flex-row gap-2">
					<Text numberOfLines={1}>Next: {nextBook.title}</Text>
					<Icon as={ChevronRight} size={18} className="text-white" />
				</Button>
			)}
			<Button onPress={onClose}>
				<Text>Close</Text>
			</Button>
		</View>
	)
}
