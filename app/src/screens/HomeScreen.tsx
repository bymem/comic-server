import { router } from 'expo-router'
import { View } from 'react-native'

import {
	type BookDto,
	type SeriesDto,
	type SmartListDto,
	useBooksContinueReading,
	useBooksOnDeck,
	useBooksList,
	useCollectionsWantToRead,
	useLibrariesList,
	useSeriesList,
	useSmartListsBooks,
} from '~/api/generated'
import { BookCard, SeriesCard } from '~/components/browse/Cards'
import { CoverRow } from '~/components/browse/CoverRow'
import { Screen } from '~/components/Screen'
import { Button, Text } from '~/components/ui'
import { useSmartListPins } from '~/hooks/useSmartListPins'
import { useAuthStore } from '~/stores/auth'

/** Home: Continue reading, On deck, Want to read, pinned smart lists (spec 6.7), and what's new. */
export default function HomeScreen() {
	const isAdmin = useAuthStore((state) => state.user?.isAdmin)
	const libraries = useLibrariesList()
	const reading = useBooksContinueReading({ limit: 20 })
	const onDeck = useBooksOnDeck({ limit: 20 })
	const books = useBooksList({ sort: 'Added', descending: true, limit: 20 })
	const series = useSeriesList({ sort: 'Added', descending: true, limit: 20 })
	const wantToRead = useCollectionsWantToRead()
	const pins = useSmartListPins()
	const wanted: ({ series: SeriesDto } | { book: BookDto })[] = [
		...(wantToRead.data?.series ?? []).map((item) => ({ series: item })),
		...(wantToRead.data?.books ?? []).map((book) => ({ book })),
	]

	const refreshing = books.isRefetching || series.isRefetching || reading.isRefetching || onDeck.isRefetching || wantToRead.isRefetching
	const refresh = () => {
		reading.refetch()
		onDeck.refetch()
		wantToRead.refetch()
		books.refetch()
		series.refetch()
		libraries.refetch()
	}

	const empty = libraries.data?.length === 0
	const scanning = !empty && books.data?.items?.length === 0

	return (
		<Screen title="Home" wide onRefresh={refresh} refreshing={refreshing}>
			{empty && (
				<View className="items-start gap-3">
					<Text className="text-foreground-muted">
						{isAdmin ? 'Add a library to start reading.' : 'There are no libraries on this server yet.'}
					</Text>
					{isAdmin && (
						<Button variant="brand" onPress={() => router.push('/settings/libraries/new')}>
							<Text>Add a library</Text>
						</Button>
					)}
				</View>
			)}
			{scanning && <Text className="text-foreground-muted">No books yet — they appear here while the first scan runs.</Text>}

			<CoverRow
				title="Continue reading"
				items={reading.data ?? []}
				keyOf={(book) => book.id!}
				renderItem={(book, width) => (
					<BookCard book={book} width={width} subtitle={book.progress ? `Page ${book.progress.page} of ${book.pageCount}` : book.seriesName} read />
				)}
			/>
			<CoverRow
				title="On deck"
				items={onDeck.data ?? []}
				keyOf={(book) => book.id!}
				renderItem={(book, width) => (
					<BookCard book={book} width={width} subtitle={[book.seriesName, book.number && `#${book.number}`].filter(Boolean).join(' · ')} />
				)}
			/>
			<CoverRow
				title="Want to read"
				onTitlePress={() => router.push('/lists/want-to-read')}
				items={wanted}
				keyOf={(item) => ('series' in item ? `s${item.series.id}` : `b${item.book.id}`)}
				renderItem={(item, width) =>
					'series' in item ? <SeriesCard series={item.series} width={width} /> : <BookCard book={item.book} width={width} subtitle={item.book.seriesName} />
				}
			/>
			{pins.pinned.map((list) => (
				<SmartListRow key={list.id} list={list} />
			))}
			<CoverRow
				title="Recently added"
				items={books.data?.items ?? []}
				keyOf={(book) => book.id!}
				renderItem={(book, width) => <BookCard book={book} width={width} subtitle={book.seriesName} />}
			/>
			<CoverRow
				title="New series"
				items={series.data?.items ?? []}
				keyOf={(item) => item.id!}
				renderItem={(item, width) => <SeriesCard series={item} width={width} />}
			/>
		</Screen>
	)
}

/** A smart list pinned to Home: its first books; the title opens the whole list. */
function SmartListRow({ list }: { list: SmartListDto }) {
	const books = useSmartListsBooks(list.id!, { limit: 20 })
	return (
		<CoverRow
			title={list.name ?? ''}
			onTitlePress={() => router.push(`/lists/smart/${list.id}`)}
			items={books.data?.items ?? []}
			keyOf={(item) => item.book!.id!}
			renderItem={(item, width) => <BookCard book={item.book!} width={width} subtitle={item.book!.seriesName} />}
		/>
	)
}
