import { router } from 'expo-router'
import { Check } from 'lucide-react-native'
import { useState } from 'react'
import { Platform, Pressable, View } from 'react-native'

import type { BookDto, SeriesDto } from '~/api/generated'
import { BookMenuSheet, SeriesMenuSheet } from '~/components/browse/BookActions'
import { Cover, CoverHoverContext, CoverInCardContext, readingPercentage } from '~/components/browse/Cover'
import { useSelectionContext } from '~/components/browse/Selection'
import { Icon, Text } from '~/components/ui'
import { count } from '~/lib/format'
import { useBrowseHref } from '~/lib/useBrowseHref'
import { useDesktopLayout } from '~/lib/useDesktopLayout'
import { cn } from '~/lib/utils'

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
	const desktop = useDesktopLayout()
	// Web: the cover's edge (desktop: the card's) turns brand-coloured under the pointer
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
				// Desktop (Stump-like): a bordered card, the cover on top and the text in a footer below it
				className={cn(
					'active:opacity-80',
					desktop ? cn('squircle overflow-hidden rounded-lg border bg-background-surface', hovered ? 'border-edge-brand' : 'border-edge') : 'gap-2',
				)}
				role={selected === undefined ? 'link' : 'checkbox'}
				aria-checked={selected}
			>
				<CoverInCardContext.Provider value={desktop}>
					<CoverHoverContext.Provider value={hovered}>{children}</CoverHoverContext.Provider>
				</CoverInCardContext.Provider>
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

/**
 * A card's title: always two lines high (one-line titles too), so the cards in a row line up.
 * Desktop: one line in the card's footer, a step smaller, like Stump.
 */
function CardTitle({ children }: { children?: string | null }) {
	const desktop = useDesktopLayout()
	return (
		<Text size="sm" className="font-medium" style={desktop ? { fontSize: 13, lineHeight: 18 } : { fontSize: 14, lineHeight: 20, height: 40 }} numberOfLines={desktop ? 1 : 2}>
			{children}
		</Text>
	)
}

/** The text under a card's cover; on desktop the card's padded footer. */
function CardFooter({ children }: { children: React.ReactNode }) {
	return <View className="desktop:gap-0.5 desktop:px-2.5 desktop:py-2">{children}</View>
}

/** `onOpen` runs before the series page opens (the search overlay closes itself with it). */
export function SeriesCard({ series, width, onOpen }: CardProps & { series: SeriesDto; onOpen?: () => void }) {
	const href = useBrowseHref()
	const [menu, setMenu] = useState(false)
	return (
		<CardFrame
			width={width}
			onPress={() => {
				onOpen?.()
				router.push(href.series(series.id!))
			}}
			onMenu={() => setMenu(true)}
			sheet={menu && <SeriesMenuSheet seriesId={series.id!} onClose={() => setMenu(false)} />}
		>
			<Cover thumbnail={series.cover} title={series.name ?? ''} />
			<CardFooter>
				<CardTitle>{series.name}</CardTitle>
				<Text size="xs" className="text-foreground-muted">
					{count(series.bookCount, 'book')}
				</Text>
			</CardFooter>
		</CardFrame>
	)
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
	const open = () => router.push(read ? `/read/${book.id}` : href.book(book.id!))
	return (
		<CardFrame
			width={width}
			onPress={selection.selecting ? () => selection.toggle(book.id!) : open}
			onMenu={() => (selection.selecting ? selection.toggle(book.id!) : setMenu(true))}
			selected={selection.selecting ? selection.selected.has(book.id!) : undefined}
			sheet={menu && <BookMenuSheet bookId={book.id!} onClose={() => setMenu(false)} />}
		>
			<Cover thumbnail={book.thumbnail} title={book.title ?? ''} progress={readingPercentage(book.progress)} badge={book.number && `#${book.number}`} />
			<CardFooter>
				<CardTitle>{book.title}</CardTitle>
				{subtitle && (
					<Text size="xs" className="text-foreground-muted" numberOfLines={1}>
						{subtitle}
					</Text>
				)}
			</CardFooter>
		</CardFrame>
	)
}
