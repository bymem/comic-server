import { router } from 'expo-router'
import { Pressable, View } from 'react-native'

import type { BookDto, SeriesDto } from '~/api/generated'
import { Cover, readingPercentage } from '~/components/browse/Cover'
import { Text } from '~/components/ui'
import { count } from '~/lib/format'
import { useBrowseHref } from '~/lib/useBrowseHref'

type CardProps = {
	/** Fixed width for rows; grids fill their cell. */
	width?: number
}

function CardFrame({ width, onPress, children }: CardProps & { onPress: () => void; children: React.ReactNode }) {
	return (
		<Pressable onPress={onPress} style={width ? { width } : undefined} className="gap-1.5 active:opacity-80 web:hover:opacity-90" role="link">
			{children}
		</Pressable>
	)
}

export function SeriesCard({ series, width }: CardProps & { series: SeriesDto }) {
	const href = useBrowseHref()
	return (
		<CardFrame width={width} onPress={() => router.push(href.series(series.id!))}>
			<Cover thumbnail={series.cover} title={series.name ?? ''} />
			<View>
				<Text size="sm" className="font-medium" numberOfLines={2}>
					{series.name}
				</Text>
				<Text size="xs" className="text-foreground-muted">
					{count(series.bookCount, 'book')}
				</Text>
			</View>
		</CardFrame>
	)
}

/**
 * A book's cover with its title; `subtitle` is e.g. the series name (Home) or the number (in a series).
 * `read` opens the reader straight away (Continue reading) instead of the book page.
 */
export function BookCard({ book, width, subtitle, read }: CardProps & { book: BookDto; subtitle?: string | null; read?: boolean }) {
	const href = useBrowseHref()
	return (
		<CardFrame width={width} onPress={() => router.push(read ? `/read/${book.id}` : href.book(book.id!))}>
			<Cover thumbnail={book.thumbnail} title={book.title ?? ''} progress={readingPercentage(book.progress)} />
			<View>
				<Text size="sm" className="font-medium" numberOfLines={2}>
					{book.title}
				</Text>
				{subtitle && (
					<Text size="xs" className="text-foreground-muted" numberOfLines={1}>
						{subtitle}
					</Text>
				)}
			</View>
		</CardFrame>
	)
}
