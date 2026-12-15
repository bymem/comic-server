import { useQueryClient } from '@tanstack/react-query'
import { Image } from 'expo-image'
import { router, useNavigation } from 'expo-router'
import { LinearGradient } from 'expo-linear-gradient'
import { Bookmark, BookmarkCheck, ChevronRight, List, Settings2, X } from 'lucide-react-native'
import { useColorScheme } from 'nativewind'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Platform, StyleSheet, type TVRemoteEvent, useTVEventHandler, useWindowDimensions, View } from 'react-native'
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { TVFocusArea } from '~/components/TVFocusArea'
import type { BookDetailDto, PageDto, PanelDto, ReaderSettingsDto } from '~/api/generated'
import { bookmarksCreate, bookmarksDelete, getBookmarksListQueryKey, useBookmarksList, useBooksNeighbors, useBooksPanels } from '~/api/generated'
import { OptionsMenu } from '~/components/browse/SortMenu'
import { MenuItem } from '~/components/MenuButton'
import { BookmarksPanel } from '~/components/reader/BookmarksPanel'
import { buildSpreads, spreadIndexOf } from '~/components/reader/layout'
import { type PagedHandle, PagedView } from '~/components/reader/PagedView'
import { PageSlider } from '~/components/reader/PageSlider'
import { PageStrip } from '~/components/reader/PageStrip'
import { ReaderSheet } from '~/components/reader/ReaderSheet'
import { SettingsPanel } from '~/components/reader/SettingsPanel'
import { usePanelLock } from '~/components/reader/usePanelLock'
import { type VerticalHandle, VerticalView } from '~/components/reader/VerticalView'
import { RoundButton } from '~/components/RoundButton'
import { Button, Icon, Text } from '~/components/ui'
import { useReadingProgress } from '~/hooks/useReadingProgress'
import { useTVBack } from '~/lib/useTVMenuKey'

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
 * three fit modes, zoom), vertical scrolling, or panel by panel (spec 4.9: single whole pages, zoomed into
 * each panel the server found in turn). Keyboard on the web: arrows follow the reading direction,
 * space = next, esc = close.
 */
/** The TV remote's events; nothing on phones, tablets and the web (the hook only exists in React Native's TV edition). */
const useTVRemote: (handler: (event: TVRemoteEvent) => void) => void = Platform.isTV ? useTVEventHandler : () => {}

export function ImageReader({ book, pages, startPage, settings, onSettingsChange, onClose }: Props) {
	const screen = useWindowDimensions()
	const insets = useSafeAreaInsets()
	// The theme's background (global.css --background) as channels, for the fades behind the controls
	const dark = useColorScheme().colorScheme === 'dark'
	const backdrop = dark ? '11, 9, 10' : '255, 255, 255'
	const queryClient = useQueryClient()
	const vertical = settings.mode === 'Vertical'
	const panelMode = settings.mode === 'Panels'
	const rtl = !vertical && settings.direction === 'RightToLeft'
	const wideScreen = screen.width > screen.height && screen.width >= spreadMinWidth
	const pageCount = pages.length
	// Panel by panel zooms within whole single pages
	const fit = panelMode ? 'Screen' : (settings.fit ?? 'Screen')

	const spreads = useMemo(
		() => buildSpreads(pages, !vertical && !panelMode && !!settings.spreads && wideScreen),
		[pages, vertical, panelMode, settings.spreads, wideScreen],
	)

	// The server finds the panels in the background the first time: asked again until it has them all
	const panelsQuery = useBooksPanels(book.id!, {
		query: { enabled: panelMode, staleTime: Infinity, refetchInterval: (query) => (query.state.data?.complete ? false : 2000) },
	})
	const panelsByPage = useMemo(() => {
		const byPage = new Map<number, PanelDto[]>()
		for (const item of panelsQuery.data?.pages ?? []) {
			byPage.set(item.number!, (rtl ? item.rightToLeft : item.leftToRight) ?? [])
		}
		return byPage
	}, [panelsQuery.data, rtl])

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
	// No page turning while a panel is open (and a moment after)
	const locked = usePanelLock(sheet != null)

	const actions = useRef({ next: () => {}, previous: () => {}, close: () => {} })
	actions.current = {
		next: () => locked || (vertical ? scroller.current?.next() : atEnd ? undefined : paged.current?.next()),
		previous: () => locked || (vertical ? scroller.current?.previous() : atEnd ? previousSpread() : paged.current?.previous()),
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

	// TV remote: left and right turn pages; up and down move down and up a tall page (zoomed in, fit width) or,
	// in vertical mode, scroll (a short step when tapped, slowly while held). The centre button shows or hides the
	// controls, Play/Pause zooms in and out (a swipe on the touch surface then moves the page). While the controls
	// are up the remote moves between them instead. Menu goes back (the navigator does that)
	const remote = useRef({ barsShown: false, toggleBars })
	remote.current = { barsShown: showBars, toggleBars }
	const onRemote = useCallback(
		(event: TVRemoteEvent) => {
			if (remote.current.barsShown) {
				return
			}
			// A held Up/Down: scrolling starts on the key down (0) and stops on its release (1)
			if (vertical && (event.eventType === 'longDown' || event.eventType === 'longUp')) {
				const held = Number(event.eventKeyAction) === 0
				scroller.current?.glide(!held ? 0 : event.eventType === 'longDown' ? 1 : -1)
				return
			}
			// A press sends a key down (0) and a key up (1): act once, on the release
			if (Number(event.eventKeyAction) === 0) {
				return
			}
			if (event.eventType === 'down' || event.eventType === 'up') {
				if (vertical) {
					scroller.current?.step(event.eventType === 'down')
				} else {
					paged.current?.scroll(event.eventType === 'down')
				}
				return
			}
			const forward = rtl ? 'left' : 'right'
			const back = rtl ? 'right' : 'left'
			// Left and right turn pages; vertical mode has none to turn
			if (event.eventType === forward && !vertical) {
				actions.current.next()
			} else if (event.eventType === back && !vertical) {
				actions.current.previous()
			} else if (event.eventType === 'select') {
				remote.current.toggleBars()
			} else if (event.eventType === 'playPause' && !vertical) {
				paged.current?.toggleZoom()
			} else if (event.eventType === 'pan' && event.body) {
				paged.current?.pan(event.body.state, Number(event.body.x), Number(event.body.y))
			}
		},
		[vertical, rtl],
	)
	useTVRemote(onRemote)
	// TV: Menu first puts the controls away; with them away it goes back
	useTVBack(showBars, () => setShowBars(false))
	// TV: while the controls are up the page stack's own back (Menu) is off, so Menu reaches the line above
	// instead of tvOS closing the reader
	const navigation = useNavigation()
	useEffect(() => {
		if (Platform.isTV) {
			navigation.setOptions({ gestureEnabled: !showBars })
		}
	}, [navigation, showBars])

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
					locked={locked}
					barsShown={showBars}
					footer={<EndOfBook book={book} onClose={onClose} inline />}
				/>
			) : (
				<PagedView
					// A new view per layout; turning pages keeps it (it moves the pages along)
					key={`${fit}-${screen.width}x${screen.height}`}
					ref={paged}
					spreads={spreadPages}
					index={spreadIndex}
					atEnd={atEnd}
					fit={fit}
					// Not known yet (still being found): the page shows whole until they come
					panels={panelMode ? panelsByPage.get(spreads[spreadIndex][0]) : undefined}
					rtl={rtl}
					fromEnd={fromEnd}
					onNext={nextSpread}
					onPrevious={previousSpread}
					onToggleBars={toggleBars}
					barsShown={showBars}
					onInteraction={touch}
					locked={locked}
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
							{/* TV: one focus area across the screen, so Up from the strip reaches the buttons at either edge */}
							<TVFocusArea style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }} pointerEvents="box-none">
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
							</TVFocusArea>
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
								{/* Not on TV: it's dragged; the strip above does its job there */}
								{!Platform.isTV && <PageSlider page={page} pageCount={pageCount} rtl={rtl} onChange={goTo} onScrub={setScrubPage} counter={false} />}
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
