import { useQueryClient } from '@tanstack/react-query'
import { Image } from 'expo-image'
import { router } from 'expo-router'
import { Bookmark, BookmarkCheck, ChevronRight, List, Settings2, X } from 'lucide-react-native'
import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react'
import { Platform, Pressable, useWindowDimensions, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import type { BookDetailDto, PageDto, ReaderSettingsDto } from '~/api/generated'
import { bookmarksCreate, bookmarksDelete, getBookmarksListQueryKey, useBookmarksList, useBooksNeighbors } from '~/api/generated'
import { BookmarksPanel } from '~/components/reader/BookmarksPanel'
import { buildSpreads, spreadIndexOf } from '~/components/reader/layout'
import { type PagedHandle, PagedView } from '~/components/reader/PagedView'
import { PageSlider } from '~/components/reader/PageSlider'
import { ReaderSheet } from '~/components/reader/ReaderSheet'
import { SettingsPanel } from '~/components/reader/SettingsPanel'
import { type VerticalHandle, VerticalView } from '~/components/reader/VerticalView'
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
	const queryClient = useQueryClient()
	const vertical = settings.mode === 'Vertical'
	const rtl = !vertical && settings.direction === 'RightToLeft'
	const wideScreen = screen.width > screen.height && screen.width >= spreadMinWidth
	const pageCount = pages.length

	const spreads = useMemo(() => buildSpreads(pages, !vertical && !!settings.spreads && wideScreen), [pages, vertical, settings.spreads, wideScreen])

	// `page` = first page shown; with a spread the second one is shown too
	const [page, setPage] = useState(startPage)
	const [fromEnd, setFromEnd] = useState(false)
	const [showBars, setShowBars] = useState(false)
	const [atEnd, setAtEnd] = useState(false)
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
		<View className="flex-1 bg-black">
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
					// A new view per spread and layout: zoom and scroll position start fresh
					key={`${shown.join('-')}-${settings.fit}-${screen.width}x${screen.height}`}
					ref={paged}
					pages={shown.map((number) => pages[number - 1])}
					fit={settings.fit ?? 'Screen'}
					rtl={rtl}
					fromEnd={fromEnd}
					onNext={nextSpread}
					onPrevious={previousSpread}
					onToggleBars={toggleBars}
					onInteraction={touch}
				/>
			)}

			{atEnd && !vertical && <EndOfBook book={book} onClose={onClose} />}

			{showBars && !atEnd && (
				<>
					<View className="absolute inset-x-0 top-0 flex-row items-center gap-1 bg-black/75 px-2 pb-2" style={{ paddingTop: insets.top + 8 }}>
						<BarButton label="Close reader" onPress={onClose}>
							<Icon as={X} size={24} className="text-white" />
						</BarButton>
						<View className="flex-1 px-1">
							<Text className="font-semibold text-white" numberOfLines={1}>
								{book.title}
							</Text>
							<Text size="sm" className="text-white/70" numberOfLines={1}>
								{book.seriesName}
							</Text>
						</View>
						<BarButton label={shownBookmark ? 'Remove bookmark' : 'Bookmark this page'} onPress={toggleBookmark}>
							<Icon as={shownBookmark ? BookmarkCheck : Bookmark} size={22} className={shownBookmark ? 'text-fill-brand' : 'text-white'} />
						</BarButton>
						<BarButton label="Bookmarks" onPress={() => setSheet('bookmarks')}>
							<Icon as={List} size={22} className="text-white" />
						</BarButton>
						<BarButton label="Reader settings" onPress={() => setSheet('settings')}>
							<Icon as={Settings2} size={22} className="text-white" />
						</BarButton>
					</View>
					<View className="absolute inset-x-0 bottom-0 bg-black/75 px-4 pt-2" style={{ paddingBottom: insets.bottom + 8 }}>
						<PageSlider page={page} pageCount={pageCount} rtl={rtl} onChange={goTo} />
					</View>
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
		<View className={inline ? 'w-full items-center gap-6 px-6 py-16' : 'absolute inset-0 items-center justify-center gap-6 bg-black/90 p-6'}>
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
