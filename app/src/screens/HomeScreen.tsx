import { router } from 'expo-router'
import { useState } from 'react'
import { Platform, View } from 'react-native'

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
import { CoverRow, MoreLink } from '~/components/browse/CoverRow'
import { AccountMenu } from '~/components/home/AccountMenu'
import { ContinueHero } from '~/components/home/ContinueHero'
import { Screen } from '~/components/Screen'
import { Button, Text } from '~/components/ui'
import { useSmartListPins } from '~/hooks/useSmartListPins'
import { useDesktopLayout } from '~/lib/useDesktopLayout'
import { useAuthStore } from '~/stores/auth'

/** Home: Continue reading, On deck, Want to read, pinned smart lists (spec 6.7), and what's new. */
export default function HomeScreen() {
	const isAdmin = useAuthStore((state) => state.user?.isAdmin)
	const desktop = useDesktopLayout()
	const libraries = useLibrariesList()

	const reading = useBooksContinueReading({ limit: 20 })
	const readingBooks = reading.data ?? []
	// The book in the middle of the hero: its cover, blurred, is the page's backdrop
	const [activeId, setActiveId] = useState<string>()
	const active = readingBooks.find((book) => book.id === activeId) ?? readingBooks[0]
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
		// No title: a greeting and the account avatar are the top; no compact bar when scrolled.
		// Desktop: "Home" in the top bar (the sidebar has the avatar), the Continue reading link on its right
		<Screen
			title={desktop ? 'Home' : ''}
			actions={
				desktop ? (
					readingBooks.length > 0 && <MoreLink label="Continue reading" onPress={() => router.push('/continue')} />
				) : (
					<View className="flex-1 flex-row items-center gap-2">
						{/* The greeting with its link right after it, on one baseline; the avatar on the far right */}
						<View className="flex-1 flex-row items-baseline gap-2">
							<Text className="shrink text-lg font-extrabold tablet:text-2xl desktop:text-xl" numberOfLines={1}>
								{greeting()}
							</Text>
							{/* The hero below is the books being read: this opens all of them */}
							{readingBooks.length > 0 && <MoreLink label="Continue reading" onPress={() => router.push('/continue')} />}
						</View>
						{/* TV: the avatar is in the top bar */}
						{!Platform.isTV && <AccountMenu />}
					</View>
				)
			}
			backdrop={active?.thumbnail?.url}
			wide
			onRefresh={refresh}
			refreshing={refreshing}
		>
			{/* Home's sections get more air between them than a page's usual spacing */}
			<View className="gap-8 pt-2 desktop:gap-6 desktop:pt-0">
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

				<ContinueHero books={readingBooks} onActive={(book) => setActiveId(book.id)} />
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
					onTitlePress={() => router.push('/recent')}
					items={books.data?.items ?? []}
					keyOf={(book) => book.id!}
					renderItem={(book, width) => <BookCard book={book} width={width} subtitle={book.seriesName} />}
				/>
				<CoverRow
					title="New series"
					onTitlePress={() => router.push('/new-series')}
					items={series.data?.items ?? []}
					keyOf={(item) => item.id!}
					renderItem={(item, width) => <SeriesCard series={item} width={width} />}
				/>
			</View>
		</Screen>
	)
}

/** "Good morning" … "Good night", by the time of day on this device. */
function greeting() {
	const hour = new Date().getHours()
	if (hour >= 5 && hour < 12) {
		return 'Good morning'
	}
	if (hour >= 12 && hour < 17) {
		return 'Good afternoon'
	}
	if (hour >= 17 && hour < 22) {
		return 'Good evening'
	}
	return 'Good night'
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
