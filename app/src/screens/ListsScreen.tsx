import { router } from 'expo-router'
import { Settings2 } from 'lucide-react-native'
import { View } from 'react-native'

import {
	type MarkedItemsDto,
	type ReadingListDto,
	type SmartListDto,
	useCollectionsFavorites,
	useCollectionsWantToRead,
	useReadingListsGet,
	useReadingListsList,
	useSmartListsBooks,
	useSmartListsList,
} from '~/api/generated'
import { type CardCover, CoverCard, maxCardCovers } from '~/components/browse/CoverCard'
import { RoundButton } from '~/components/RoundButton'
import { Screen } from '~/components/Screen'
import { Text } from '~/components/ui'
import { useBrowseHref } from '~/lib/useBrowseHref'

/**
 * The Lists tab (spec 6.7), also Library → Lists: a card per list, like the libraries. Favorites and
 * Want to read first, then smart lists, then reading lists. Making lists is in Settings → Lists.
 */
export default function ListsScreen() {
	const lists = useReadingListsList()
	const smartLists = useSmartListsList()
	const favorites = useCollectionsFavorites()
	const wantToRead = useCollectionsWantToRead()
	const href = useBrowseHref()

	return (
		<Screen
			title="Lists"
			// Opened from the Library page: a back button to it (the Lists tab is a tab's first page)
			backTo={href.lists === '/lists' ? undefined : '/library'}
			backLabel="Library"
			actions={<RoundButton icon={Settings2} label="List settings" onPress={() => router.push('/settings/lists')} />}
			onRefresh={() => {
				lists.refetch()
				smartLists.refetch()
				favorites.refetch()
				wantToRead.refetch()
			}}
			refreshing={lists.isRefetching || smartLists.isRefetching}
		>
			<CoverCard title="Favorites" covers={markedCovers(favorites.data)} onPress={() => router.push(href.list('favorites'))} />
			<CoverCard title="Want to read" covers={markedCovers(wantToRead.data)} onPress={() => router.push(href.list('want-to-read'))} />

			<Section title="Smart lists" empty={smartLists.data?.length === 0 ? 'Smart lists collect books by rules, e.g. "unread books by Alan Moore". Make one in Settings → Lists.' : undefined}>
				{smartLists.data?.map((list) => (
					<SmartListCard key={list.id} list={list} />
				))}
			</Section>

			<Section title="Reading lists" empty={lists.data?.length === 0 ? 'No reading lists yet. Make one in Settings → Lists, or use "Add to list" on a book.' : undefined}>
				{lists.data?.map((list) => (
					<ReadingListCard key={list.id} list={list} />
				))}
			</Section>
		</Screen>
	)
}

/** A heading with its cards (the plain list's heading style). */
function Section({ title, empty, children }: { title: string; empty?: string; children: React.ReactNode }) {
	return (
		<View className="gap-4">
			<Text className="text-2xl font-extrabold desktop:text-xl">{title}</Text>
			{empty && <Text className="text-foreground-muted">{empty}</Text>}
			{children}
		</View>
	)
}

/** Favorites / Want to read: series first, then books, as on their pages. */
function markedCovers(data: MarkedItemsDto | undefined): CardCover[] {
	return [
		...(data?.series ?? []).map((series) => ({ key: `s${series.id}`, title: series.name ?? '', thumbnail: series.cover })),
		...(data?.books ?? []).map((book) => ({ key: `b${book.id}`, title: book.title ?? '', thumbnail: book.thumbnail })),
	]
}

function SmartListCard({ list }: { list: SmartListDto }) {
	const href = useBrowseHref()
	const books = useSmartListsBooks(list.id!, { limit: maxCardCovers })
	const covers = (books.data?.items ?? []).map((item) => ({ key: item.book!.id!, title: item.book!.title ?? '', thumbnail: item.book!.thumbnail }))
	return <CoverCard title={list.name ?? ''} covers={covers} onPress={() => router.push(href.list(`smart/${list.id}`))} />
}

function ReadingListCard({ list }: { list: ReadingListDto }) {
	const href = useBrowseHref()
	const detail = useReadingListsGet(list.id!)
	const covers = (detail.data?.books ?? []).slice(0, maxCardCovers).map((book) => ({ key: book.id!, title: book.title ?? '', thumbnail: book.thumbnail }))
	return <CoverCard title={list.name ?? ''} covers={covers} onPress={() => router.push(href.list(`reading-list/${list.id}`))} />
}
