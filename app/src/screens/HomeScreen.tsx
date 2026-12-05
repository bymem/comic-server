import { router } from 'expo-router'
import { View } from 'react-native'

import { type BookDto, type SeriesDto, useBooksContinueReading, useBooksList, useCollectionsWantToRead, useLibrariesList, useSeriesList } from '~/api/generated'
import { BookCard, SeriesCard } from '~/components/browse/Cards'
import { CoverRow } from '~/components/browse/CoverRow'
import { Screen } from '~/components/Screen'
import { Button, Text } from '~/components/ui'
import { useAuthStore } from '~/stores/auth'

/** Home: Continue reading, Want to read (spec 6.7), and what's new. */
export default function HomeScreen() {
	const isAdmin = useAuthStore((state) => state.user?.isAdmin)
	const libraries = useLibrariesList()
	const reading = useBooksContinueReading({ limit: 20 })
	const books = useBooksList({ sort: 'Added', descending: true, limit: 20 })
	const series = useSeriesList({ sort: 'Added', descending: true, limit: 20 })
	const wantToRead = useCollectionsWantToRead()
	const wanted: ({ series: SeriesDto } | { book: BookDto })[] = [
		...(wantToRead.data?.series ?? []).map((item) => ({ series: item })),
		...(wantToRead.data?.books ?? []).map((book) => ({ book })),
	]

	const refreshing = books.isRefetching || series.isRefetching || reading.isRefetching || wantToRead.isRefetching
	const refresh = () => {
		reading.refetch()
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
				title="Want to read"
				items={wanted}
				keyOf={(item) => ('series' in item ? `s${item.series.id}` : `b${item.book.id}`)}
				renderItem={(item, width) =>
					'series' in item ? <SeriesCard series={item.series} width={width} /> : <BookCard book={item.book} width={width} subtitle={item.book.seriesName} />
				}
			/>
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
