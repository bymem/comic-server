import { router } from 'expo-router'
import type { ReactNode } from 'react'
import { View } from 'react-native'

import { type BookDto, type SeriesDto, SeriesKind, type ThumbnailDto } from '~/api/generated'
import { seriesDetail } from '~/components/browse/Cards'
import { Cover, readingPercentage } from '~/components/browse/Cover'
import { Text } from '~/components/ui'
import { count } from '~/lib/format'
import { useBrowseHref } from '~/lib/useBrowseHref'
import { Pressable } from '~/components/ui/pressable'

/**
 * Desktop table view (Stump-like): one row per item, a small cover, the name and a few columns.
 * The rows of a page line up: each column has its own width.
 */
function Row({ thumbnail, title, progress, onPress, children }: { thumbnail?: ThumbnailDto; title: string; progress?: number; onPress: () => void; children: ReactNode }) {
	return (
		<Pressable onPress={onPress} role="link" tvFocus="row" className="h-14 flex-row items-center gap-4 border-b border-edge px-2 web:hover:bg-background-surface-hover">
			<View style={{ width: 28 }}>
				<Cover thumbnail={thumbnail} title={title} progress={progress} />
			</View>
			<Text size="sm" numberOfLines={1} className="flex-1 font-medium">
				{title}
			</Text>
			{children}
		</Pressable>
	)
}

/** A muted column of a table row, at a fixed width so the rows line up. */
function Cell({ width, children }: { width: number; children: ReactNode }) {
	return (
		<Text size="sm" numberOfLines={1} className="text-foreground-muted" style={{ width }}>
			{children}
		</Text>
	)
}

const added = (date?: string) => (date ? new Date(date).toLocaleDateString() : '')

export function SeriesRow({ series }: { series: SeriesDto }) {
	const href = useBrowseHref()
	// A one-shot opens its book, like its card
	const open = series.kind === SeriesKind.OneShot && series.bookId ? href.book(series.bookId) : href.series(series.id!)
	return (
		<Row thumbnail={series.cover} title={series.name ?? ''} onPress={() => router.push(open)}>
			<Cell width={90}>{seriesDetail(series)}</Cell>
			<Cell width={100}>{added(series.createdAt)}</Cell>
		</Row>
	)
}

/** `showSeries`: a column with the book's series (pages listing books from several series). */
export function BookRow({ book, showSeries }: { book: BookDto; showSeries?: boolean }) {
	const href = useBrowseHref()
	return (
		<Row thumbnail={book.thumbnail} title={book.title ?? ''} progress={readingPercentage(book.progress)} onPress={() => router.push(href.book(book.id!))}>
			{showSeries && <Cell width={200}>{book.oneShot ? '' : book.seriesName}</Cell>}
			<Cell width={50}>{book.number ? `#${book.number}` : ''}</Cell>
			<Cell width={80}>{book.pageCount ? count(book.pageCount, 'page') : ''}</Cell>
			<Cell width={100}>{added(book.createdAt)}</Cell>
		</Row>
	)
}
