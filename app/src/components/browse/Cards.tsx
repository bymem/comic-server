import { router } from 'expo-router'
import { Check } from 'lucide-react-native'
import { useState } from 'react'
import { Platform, View } from 'react-native'

import { type BookDto, type SeriesDto, SeriesKind } from '~/api/generated'
import { BookMenuSheet, SeriesMenuSheet } from '~/components/browse/BookActions'
import { Cover, CoverHoverContext, readingPercentage } from '~/components/browse/Cover'
import { useSelectionContext } from '~/components/browse/Selection'
import { Icon, Text } from '~/components/ui'
import { count } from '~/lib/format'
import { useBrowseHref } from '~/lib/useBrowseHref'
import { tv } from '~/lib/tvScale'
import { useDesktopLayout } from '~/lib/useDesktopLayout'
import { Pressable } from '~/components/ui/pressable'

type CardProps = {
	/** Fixed width for rows; grids fill their cell. */
	width?: number
}

type FrameProps = CardProps & {
	onPress: () => void
	/** Opens the card's menu (long press). */
	onMenu: () => void
	/** Select mode: a tick on the cover. */
	selected?: boolean
	/** The open menu; outside the Pressable, or taps in it would reach the card too (React events pass through portals). */
	sheet?: React.ReactNode
	children: React.ReactNode
}

function CardFrame({ width, onPress, onMenu, selected, sheet, children }: FrameProps) {
	// Web: the cover's edge turns brand-coloured under the pointer
	const [hovered, setHovered] = useState(false)
	// Web: right-click opens the same menu as a long press (react-native-web passes onContextMenu to the element)
	const contextMenu =
		Platform.OS === 'web'
			? {
					onContextMenu: (event: { preventDefault: () => void }) => {
						event.preventDefault()
						onMenu()
					},
				}
			: {}

	return (
		<>
			<Pressable
				{...contextMenu}
				onPress={onPress}
				onLongPress={onMenu}
				onHoverIn={() => setHovered(true)}
				onHoverOut={() => setHovered(false)}
				style={width ? { width } : undefined}
				// TV: the cover itself lights up while the remote is on it
				tvFocus="self"
				className="gap-2 active:opacity-80"
				role={selected === undefined ? 'link' : 'checkbox'}
				aria-checked={selected}
			>
				<CoverHoverContext.Provider value={hovered}>{children}</CoverHoverContext.Provider>
				{selected !== undefined && (
					<View
						className={`absolute right-1.5 top-1.5 h-7 w-7 items-center justify-center rounded-full border-2 border-white ${selected ? 'bg-fill-brand' : 'bg-black/30'}`}
					>
						{selected && <Icon as={Check} size={16} className="text-white" />}
					</View>
				)}
			</Pressable>
			{sheet}
		</>
	)
}

/** A card's title: always two lines high (one-line titles too), so the cards in a row line up. */
function CardTitle({ children }: { children?: string | null }) {
	// Desktop: a step smaller, like the rest of its text
	const desktop = useDesktopLayout()
	return (
		<Text size="sm" className="font-medium" style={desktop ? { fontSize: 13, lineHeight: 18, height: 36 } : { fontSize: tv(14), lineHeight: tv(20), height: tv(40) }} numberOfLines={2}>
			{children}
		</Text>
	)
}

/** `onOpen` runs before the series page opens (the search overlay closes itself with it). */
export function SeriesCard({ series, width, onOpen }: CardProps & { series: SeriesDto; onOpen?: () => void }) {
	const href = useBrowseHref()
	const [menu, setMenu] = useState(false)
	// A one-shot (a loose book) opens its book and has the book's menu; a Parent (a folder of series) says how many it holds.
	// TV: the one-shot opens straight in the reader, as books do there (BookCard)
	const oneShot = series.kind === SeriesKind.OneShot && !!series.bookId
	const oneShotHref = Platform.isTV ? (`/read/${series.bookId}` as const) : href.book(series.bookId!)
	return (
		<CardFrame
			width={width}
			onPress={() => {
				onOpen?.()
				router.push(oneShot ? oneShotHref : href.series(series.id!))
			}}
			onMenu={() => setMenu(true)}
			sheet={
				menu &&
				(oneShot ? <BookMenuSheet bookId={series.bookId!} onClose={() => setMenu(false)} /> : <SeriesMenuSheet seriesId={series.id!} onClose={() => setMenu(false)} />)
			}
		>
			<Cover thumbnail={series.cover} title={series.name ?? ''} />
			<View>
				<CardTitle>{series.name}</CardTitle>
				<Text size="xs" className="text-foreground-muted">
					{seriesDetail(series)}
				</Text>
			</View>
		</CardFrame>
	)
}

/** The grey line under a series: its books, a Parent's series, or "One-shot". */
export function seriesDetail(series: SeriesDto) {
	if (series.kind === SeriesKind.OneShot) {
		return 'One-shot'
	}
	return series.kind === SeriesKind.Parent ? count(series.childCount, 'series', 'series') : count(series.bookCount, 'book')
}

/**
 * A book's cover with its title; `subtitle` is e.g. the series name (Home) or the number (in a series).
 * `read` opens the reader straight away (Continue reading) instead of the book page.
 * Long press opens the book's menu; in select mode a tap selects it.
 */
export function BookCard({ book, width, subtitle, read }: CardProps & { book: BookDto; subtitle?: string | null; read?: boolean }) {
	const href = useBrowseHref()
	const selection = useSelectionContext()
	const [menu, setMenu] = useState(false)
	// TV: a book opens straight in the reader, quickest with the remote (the book page is for phones and the web)
	const open = () => router.push(read || Platform.isTV ? `/read/${book.id}` : href.book(book.id!))
	return (
		<CardFrame
			width={width}
			onPress={selection.selecting ? () => selection.toggle(book.id!) : open}
			onMenu={() => (selection.selecting ? selection.toggle(book.id!) : setMenu(true))}
			selected={selection.selecting ? selection.selected.has(book.id!) : undefined}
			sheet={menu && <BookMenuSheet bookId={book.id!} onClose={() => setMenu(false)} />}
		>
			<Cover thumbnail={book.thumbnail} title={book.title ?? ''} progress={readingPercentage(book.progress)} badge={book.number && `#${book.number}`} />
			<View>
				<CardTitle>{book.title}</CardTitle>
				{/* A one-shot's "series" is just itself: not shown as its subtitle */}
				{subtitle && !(book.oneShot && subtitle === book.seriesName) && (
					<Text size="xs" className="text-foreground-muted" numberOfLines={1}>
						{subtitle}
					</Text>
				)}
			</View>
		</CardFrame>
	)
}
