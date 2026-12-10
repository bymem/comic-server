import { LinearGradient } from 'expo-linear-gradient'
import { router } from 'expo-router'
import { Check } from 'lucide-react-native'
import { useState } from 'react'
import { Platform, Pressable, StyleSheet, View } from 'react-native'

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
				// Desktop (Stump-like): a bordered card; a book's text over its cover, a series' name above its stacked covers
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
 * Desktop: a step smaller, like the rest of its text; `light` over a cover (a book card's footer).
 */
function CardTitle({ children, light }: { children?: string | null; light?: boolean }) {
	const desktop = useDesktopLayout()
	return (
		<Text
			size="sm"
			className={cn(desktop ? 'font-semibold' : 'font-medium', light && 'text-white')}
			style={desktop ? { fontSize: 13, lineHeight: 17, height: light ? undefined : 34 } : { fontSize: 14, lineHeight: 20, height: 40 }}
			numberOfLines={2}
		>
			{children}
		</Text>
	)
}

/**
 * The text under a book's cover. Desktop (Stump-like): laid over the cover's foot instead, white on a
 * dark fade, clear of the progress bar.
 */
function BookFooter({ title, subtitle }: { title?: string | null; subtitle?: string | null }) {
	const desktop = useDesktopLayout()
	if (desktop) {
		return (
			<View className="absolute inset-x-0 bottom-0 px-2.5 pb-2.5 pt-10" pointerEvents="none">
				<LinearGradient colors={['rgba(0,0,0,0)', 'rgba(0,0,0,0.85)']} style={StyleSheet.absoluteFill} />
				<CardTitle light>{title}</CardTitle>
				{subtitle && (
					<Text size="xs" className="text-white/70" numberOfLines={1}>
						{subtitle}
					</Text>
				)}
			</View>
		)
	}
	return (
		<View>
			<CardTitle>{title}</CardTitle>
			{subtitle && (
				<Text size="xs" className="text-foreground-muted" numberOfLines={1}>
					{subtitle}
				</Text>
			)}
		</View>
	)
}

/**
 * Desktop (Stump-like): a series card's cover as the top of a stack, edges of the books behind it showing
 * on the right; the card's foot crops it.
 */
function CoverStack({ children }: { children: React.ReactNode }) {
	return (
		<View className="px-2.5 pt-1">
			<View style={{ marginRight: 14 }}>
				<View className="absolute bottom-0 rounded-t-md border border-edge bg-white/10" style={{ top: 10, right: -14, left: 14 }} />
				<View className="absolute bottom-0 rounded-t-md border border-edge bg-white/20" style={{ top: 5, right: -7, left: 7 }} />
				<View className="overflow-hidden rounded-t-md">{children}</View>
			</View>
		</View>
	)
}

/** `onOpen` runs before the series page opens (the search overlay closes itself with it). */
export function SeriesCard({ series, width, onOpen }: CardProps & { series: SeriesDto; onOpen?: () => void }) {
	const href = useBrowseHref()
	const desktop = useDesktopLayout()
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
			{desktop ? (
				// Desktop (Stump-like): the name on top, the covers stacked below it
				<>
					<View className="px-2.5 pb-1.5 pt-2">
						<CardTitle>{series.name}</CardTitle>
						<Text size="xs" className="text-foreground-muted">
							{count(series.bookCount, 'book')}
						</Text>
					</View>
					<CoverStack>
						<Cover thumbnail={series.cover} title={series.name ?? ''} />
					</CoverStack>
				</>
			) : (
				<>
					<Cover thumbnail={series.cover} title={series.name ?? ''} />
					<View>
						<CardTitle>{series.name}</CardTitle>
						<Text size="xs" className="text-foreground-muted">
							{count(series.bookCount, 'book')}
						</Text>
					</View>
				</>
			)}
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
			<BookFooter title={book.title} subtitle={subtitle} />
		</CardFrame>
	)
}
