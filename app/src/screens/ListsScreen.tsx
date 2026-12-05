import { router } from 'expo-router'
import { BookmarkCheck, Heart, ListOrdered } from 'lucide-react-native'
import { useState } from 'react'
import { View } from 'react-native'

import { readingListsCreate, useReadingListsList } from '~/api/generated'
import { useRefreshReadingLists } from '~/components/browse/ReadingListPicker'
import { ListGroup, ListRow } from '~/components/List'
import { Screen } from '~/components/Screen'
import { Button, RawInput, Text } from '~/components/ui'

/** The Lists tab (spec 6.7): Favorites and Want to read first, then the user's reading lists. Smart lists join later. */
export default function ListsScreen() {
	const lists = useReadingListsList()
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
		<Screen title="Lists" onRefresh={lists.refetch} refreshing={lists.isRefetching}>
			<ListGroup>
				<ListRow icon={Heart} label="Favorites" onPress={() => router.push('/lists/favorites')} />
				<ListRow icon={BookmarkCheck} label="Want to read" onPress={() => router.push('/lists/want-to-read')} />
			</ListGroup>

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
