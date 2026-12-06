import { useQueryClient } from '@tanstack/react-query'
import { Check } from 'lucide-react-native'
import { useState } from 'react'
import { ActivityIndicator, Pressable, ScrollView, View } from 'react-native'

import { readingListsAddBooks, readingListsCreate, readingListsRemoveBook, useReadingListsList } from '~/api/generated'
import { Sheet } from '~/components/Sheet'
import { Button, Icon, RawInput, Text } from '~/components/ui'
import { queryPath } from '~/lib/queryPath'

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
				<ScrollView className="squircle grow-0 rounded-xl bg-background-surface">
					{lists.data.map((list, index) => (
						<Pressable
							key={list.id}
							disabled={busy}
							onPress={() =>
								many
									? run(() => readingListsAddBooks(list.id!, { bookIds })).then(() => setAdded((current) => [...current, list.id!]))
									: run(() => (list.containsBook ? readingListsRemoveBook(list.id!, bookId) : readingListsAddBooks(list.id!, { bookIds: [bookId] })))
							}
							className={`min-h-12 flex-row items-center gap-3 px-4 py-2 ${index > 0 ? 'border-t border-edge' : ''}`}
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
