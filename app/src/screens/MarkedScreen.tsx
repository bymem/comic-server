import { useState } from 'react'
import { View } from 'react-native'

import { type BookDto, type SeriesDto, useCollectionsFavorites, useCollectionsWantToRead } from '~/api/generated'
import { BookCard, SeriesCard } from '~/components/browse/Cards'
import { CoverGrid } from '~/components/browse/CoverGrid'
import { SelectMenuItem, SelectionProvider, useSelection } from '~/components/browse/Selection'
import { OptionsMenu, SortItems, type SortValue } from '~/components/browse/SortMenu'
import { ScreenHeader } from '~/components/Screen'
import { Text } from '~/components/ui'
import type { Mark } from '~/hooks/useMarks'
import { count } from '~/lib/format'
import { useBrowseHref } from '~/lib/useBrowseHref'

type Item = { series: SeriesDto } | { book: BookDto }

const titles: Record<Mark, { title: string; empty: string }> = {
	favorite: { title: 'Favorites', empty: 'Tap the heart on a book or series to add it here.' },
	wantToRead: { title: 'Want to read', empty: 'Tap "Want to read" on a book or series to add it here.' },
}

/** Favorites or Want to read (spec 6.2, 6.3): series first, then books, most recently added first. */
export default function MarkedScreen({ mark }: { mark: Mark }) {
	// Both hooks are called (hook rules); only the one in use fetches
	const favorites = useCollectionsFavorites({ query: { enabled: mark === 'favorite' } })
	const wantToRead = useCollectionsWantToRead({ query: { enabled: mark === 'wantToRead' } })
	const query = mark === 'favorite' ? favorites : wantToRead
	const href = useBrowseHref()
	// The server sends them newest first; A–Z sorts here (the whole list is loaded)
	const [sort, setSort] = useState<SortValue>('added')
	const byName = (a: string | null | undefined, b: string | null | undefined) => (a ?? '').localeCompare(b ?? '', undefined, { sensitivity: 'base' })
	const series = [...(query.data?.series ?? [])]
	const books = [...(query.data?.books ?? [])]
	if (sort === 'name') {
		series.sort((a, b) => byName(a.name, b.name))
		books.sort((a, b) => byName(a.title, b.title))
	}
	const items: Item[] = [...series.map((item) => ({ series: item })), ...books.map((book) => ({ book }))]
	const selection = useSelection()
	const bookIds = (query.data?.books ?? []).map((book) => book.id!)

	return (
		<View className="flex-1">
			<SelectionProvider value={selection.value}>
				<CoverGrid
					items={items}
					keyOf={(item) => ('series' in item ? `s${item.series.id}` : `b${item.book.id}`)}
					renderItem={(item) => ('series' in item ? <SeriesCard series={item.series} /> : <BookCard book={item.book} subtitle={item.book.seriesName} />)}
					header={
						<ScreenHeader
							title={titles[mark].title}
							backTo={href.root}
							backLabel="Back"
							subtitle={query.data ? `${count(series.length, 'series', 'series')} · ${count(books.length, 'book')}` : ' '}
							actions={
								<OptionsMenu>
									<SortItems value={sort} onChange={setSort} divider={bookIds.length > 0 && !selection.selecting} />
									<SelectMenuItem selection={selection} allIds={bookIds} />
								</OptionsMenu>
							}
						/>
					}
					empty={<Text className="px-2 text-foreground-muted">{titles[mark].empty}</Text>}
					isLoading={query.isLoading}
					hasNextPage={false}
					isFetchingNextPage={false}
					fetchNextPage={() => {}}
					refreshing={query.isRefetching}
					onRefresh={query.refetch}
				/>
			</SelectionProvider>
			{selection.bar}
		</View>
	)
}
