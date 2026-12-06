import { router } from 'expo-router'
import { ArrowUpDown, BookmarkCheck, Heart, ListFilter, ListOrdered, Plus } from 'lucide-react-native'
import { useState } from 'react'
import { View } from 'react-native'

import { readingListsCreate, useReadingListsList, useSmartListsList } from '~/api/generated'
import { useRefreshReadingLists } from '~/components/browse/ReadingListPicker'
import { ListGroup, ListRow } from '~/components/List'
import { ReorderList } from '~/components/ReorderList'
import { Screen } from '~/components/Screen'
import { Sheet } from '~/components/Sheet'
import { Button, Icon, RawInput, Text } from '~/components/ui'
import { useSmartListPins } from '~/hooks/useSmartListPins'

/** The Lists tab (spec 6.7): Favorites and Want to read first, then smart lists, then reading lists. */
export default function ListsScreen() {
	const lists = useReadingListsList()
	const smartLists = useSmartListsList()
	const pins = useSmartListPins()
	const [ordering, setOrdering] = useState(false)
	const refresh = useRefreshReadingLists()
	const [name, setName] = useState('')

	const create = async () => {
		const clean = name.trim()
		if (!clean) {
			return
		}
		const list = await readingListsCreate({ name: clean })
		setName('')
		await refresh()
		router.push(`/lists/reading-list/${list.id}`)
	}

	return (
		<Screen
			title="Lists"
			onRefresh={() => {
				lists.refetch()
				smartLists.refetch()
			}}
			refreshing={lists.isRefetching || smartLists.isRefetching}
		>
			<ListGroup>
				<ListRow icon={Heart} label="Favorites" onPress={() => router.push('/lists/favorites')} />
				<ListRow icon={BookmarkCheck} label="Want to read" onPress={() => router.push('/lists/want-to-read')} />
			</ListGroup>

			<View className="gap-1.5">
				<Text size="sm" className="px-1 font-semibold uppercase tracking-wide text-foreground-muted">
					Smart lists
				</Text>
				{smartLists.data?.length === 0 && <Text className="px-1 text-foreground-muted">Smart lists collect books by rules, e.g. "unread books by Alan Moore".</Text>}
				{!!smartLists.data?.length && (
					<ListGroup>
						{smartLists.data.map((list) => (
							<ListRow
								key={list.id}
								icon={ListFilter}
								label={list.name ?? ''}
								description={[list.pinPosition != null ? 'On Home' : undefined, list.description].filter(Boolean).join(' · ') || undefined}
								onPress={() => router.push(`/lists/smart/${list.id}`)}
							/>
						))}
						{pins.pinned.length > 1 && <ListRow icon={ArrowUpDown} label="Order on Home" onPress={() => setOrdering(true)} />}
					</ListGroup>
				)}
				<Button variant="outline" onPress={() => router.push('/lists/smart/new')} className="flex-row gap-2 self-start">
					<Icon as={Plus} size={18} className="text-foreground" />
					<Text>New smart list</Text>
				</Button>
			</View>

			<View className="gap-1.5">
				<Text size="sm" className="px-1 font-semibold uppercase tracking-wide text-foreground-muted">
					Reading lists
				</Text>
				{lists.data?.length === 0 && (
					<Text className="px-1 text-foreground-muted">No reading lists yet. Make one below, or use "Add to list" on a book.</Text>
				)}
				{!!lists.data?.length && (
					<ListGroup>
						{lists.data.map((list) => (
							<ListRow
								key={list.id}
								icon={ListOrdered}
								label={list.name ?? ''}
								description={progressText(list.bookCount ?? 0, list.finishedCount ?? 0)}
								onPress={() => router.push(`/lists/reading-list/${list.id}`)}
							/>
						))}
					</ListGroup>
				)}
				<View className="flex-row gap-2 pt-1">
					<RawInput value={name} onChangeText={setName} placeholder="New reading list" aria-label="New reading list name" onSubmitEditing={create} className="flex-1" />
					<Button variant="brand" onPress={create} disabled={!name.trim()}>
						<Text>Create</Text>
					</Button>
				</View>
			</View>
			{ordering && (
				<Sheet title="Order on Home" onClose={() => setOrdering(false)}>
					<View className="squircle overflow-hidden rounded-xl bg-background-surface">
						<ReorderList
							key={pins.pinned.map((list) => list.id).join()}
							items={pins.pinned}
							keyOf={(list) => list.id!}
							rowHeight={52}
							onReorder={(ordered) => pins.reorder(ordered.map((list) => list.id!))}
							renderRow={(list) => <Text className="px-4">{list.name}</Text>}
						/>
					</View>
				</Sheet>
			)}
		</Screen>
	)
}

/** "Empty", "12 books", "3 of 12 read", "All 12 read" */
function progressText(books: number, finished: number): string {
	if (books === 0) {
		return 'Empty'
	}
	if (finished === 0) {
		return books === 1 ? '1 book' : `${books} books`
	}
	return finished === books ? `All ${books} read` : `${finished} of ${books} read`
}
