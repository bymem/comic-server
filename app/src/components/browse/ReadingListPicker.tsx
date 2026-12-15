import { useQueryClient } from '@tanstack/react-query'
import { Check } from 'lucide-react-native'
import { useState } from 'react'
import { ActivityIndicator, ScrollView, View } from 'react-native'

import { readingListsAddBooks, readingListsCreate, readingListsRemoveBook, useReadingListsList } from '~/api/generated'
import { Sheet } from '~/components/Sheet'
import { Button, Icon, RawInput, Text } from '~/components/ui'
import { queryPath } from '~/lib/queryPath'
import { Pressable } from '~/components/ui/pressable'

/** Refreshes every reading-list query (overview, pickers, list pages). */
export function useRefreshReadingLists() {
	const queryClient = useQueryClient()
	return () => queryClient.invalidateQueries({ predicate: (query) => queryPath(query).startsWith('/api/v1/reading-lists') })
}

/**
 * "Add to list": the user's reading lists with a tick on those that hold the book; tap to add or remove.
 * A new list can be made here, with the book already in it. With several books (select mode) a tap adds
 * them all to the end of the list (books already in it stay where they are).
 */
export function ReadingListPicker({ bookIds, onClose }: { bookIds: string[]; onClose: () => void }) {
	const many = bookIds.length > 1
	const bookId = bookIds[0]
	const lists = useReadingListsList(many ? undefined : { bookId }, { query: { staleTime: 0 } })
	const refresh = useRefreshReadingLists()
	const [name, setName] = useState('')
	const [busy, setBusy] = useState(false)
	// Select mode: lists the books were just added to
	const [added, setAdded] = useState<string[]>([])

	const run = async (action: () => Promise<unknown>) => {
		setBusy(true)
		try {
			await action()
			await refresh()
		} finally {
			setBusy(false)
		}
	}

	const create = () => {
		const clean = name.trim()
		if (clean) {
			run(() => readingListsCreate({ name: clean, bookIds })).then(() => setName(''))
		}
	}

	return (
		<Sheet title={many ? `Add ${bookIds.length} books to a reading list` : 'Add to reading list'} onClose={onClose}>
			{lists.isLoading && <ActivityIndicator />}
			{lists.data?.length === 0 && <Text className="text-foreground-muted">You have no reading lists yet. Make one below.</Text>}
			{!!lists.data?.length && (
				<ScrollView className="-mx-5 grow-0 tablet:-mx-6 desktop:-mx-5">
					{lists.data.map((list, index) => (
						<View key={list.id}>
						{index > 0 && <View className="mx-5 border-t border-edge tablet:mx-6 desktop:mx-5" />}
						<Pressable
							disabled={busy}
							onPress={() =>
								many
									? run(() => readingListsAddBooks(list.id!, { bookIds })).then(() => setAdded((current) => [...current, list.id!]))
									: run(() => (list.containsBook ? readingListsRemoveBook(list.id!, bookId) : readingListsAddBooks(list.id!, { bookIds: [bookId] })))
							}
							className="min-h-14 flex-row items-center gap-4 px-5 py-3 tablet:px-6 desktop:px-5"
							role="checkbox"
							aria-checked={many ? added.includes(list.id!) : !!list.containsBook}
						>
							<View className="flex-1">
								<Text>{list.name}</Text>
								<Text size="sm" className="text-foreground-muted">
									{list.bookCount === 1 ? '1 book' : `${list.bookCount} books`}
								</Text>
							</View>
							{(many ? added.includes(list.id!) : list.containsBook) && <Icon as={Check} size={20} className="text-foreground-brand" />}
						</Pressable>
						</View>
					))}
				</ScrollView>
			)}

			<View className="flex-row gap-2">
				<RawInput value={name} onChangeText={setName} placeholder="New list" aria-label="New list name" onSubmitEditing={create} className="flex-1" />
				<Button variant="brand" onPress={create} disabled={busy || !name.trim()}>
					<Text>Create</Text>
				</Button>
			</View>
		</Sheet>
	)
}
