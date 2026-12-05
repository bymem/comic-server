import { useQueryClient } from '@tanstack/react-query'
import { Check } from 'lucide-react-native'
import { useState } from 'react'
import { ActivityIndicator, Modal, Pressable, ScrollView, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { readingListsAddBooks, readingListsCreate, readingListsRemoveBook, useReadingListsList } from '~/api/generated'
import { Button, Icon, RawInput, Text } from '~/components/ui'

/** Refreshes every reading-list query (overview, pickers, list pages). */
export function useRefreshReadingLists() {
	const queryClient = useQueryClient()
	return () => queryClient.invalidateQueries({ predicate: (query) => String(query.queryKey[0]).startsWith('/api/v1/reading-lists') })
}

/**
 * "Add to list": the user's reading lists with a tick on those that hold the book; tap to add or remove.
 * A new list can be made here, with the book already in it. A sheet at the bottom on the phone.
 */
export function ReadingListPicker({ bookId, onClose }: { bookId: string; onClose: () => void }) {
	const insets = useSafeAreaInsets()
	const lists = useReadingListsList({ bookId }, { query: { staleTime: 0 } })
	const refresh = useRefreshReadingLists()
	const [name, setName] = useState('')
	const [busy, setBusy] = useState(false)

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
			run(() => readingListsCreate({ name: clean, bookIds: [bookId] })).then(() => setName(''))
		}
	}

	return (
		<Modal transparent animationType="fade" onRequestClose={onClose}>
			<Pressable className="flex-1 justify-end bg-black/40 tablet:items-center tablet:justify-center" onPress={onClose} aria-label="Close">
				<Pressable
					// Taps inside the sheet don't close it
					onPress={() => {}}
					className="squircle max-h-[80%] w-full gap-4 rounded-t-2xl bg-background p-4 tablet:max-w-md tablet:rounded-2xl"
					style={{ paddingBottom: Math.max(insets.bottom, 16) }}
					role="dialog"
					aria-label="Add to reading list"
				>
					<View className="flex-row items-center justify-between">
						<Text size="lg" className="font-semibold">
							Add to reading list
						</Text>
						<Button variant="ghost" size="sm" onPress={onClose}>
							<Text className="text-foreground-brand">Done</Text>
						</Button>
					</View>

					{lists.isLoading && <ActivityIndicator />}
					{lists.data?.length === 0 && <Text className="text-foreground-muted">You have no reading lists yet. Make one below.</Text>}
					{!!lists.data?.length && (
						<ScrollView className="squircle grow-0 rounded-xl bg-background-surface">
							{lists.data.map((list, index) => (
								<Pressable
									key={list.id}
									disabled={busy}
									onPress={() => run(() => (list.containsBook ? readingListsRemoveBook(list.id!, bookId) : readingListsAddBooks(list.id!, { bookIds: [bookId] })))}
									className={`min-h-12 flex-row items-center gap-3 px-4 py-2 ${index > 0 ? 'border-t border-edge' : ''}`}
									role="checkbox"
									aria-checked={!!list.containsBook}
								>
									<View className="flex-1">
										<Text>{list.name}</Text>
										<Text size="sm" className="text-foreground-muted">
											{list.bookCount === 1 ? '1 book' : `${list.bookCount} books`}
										</Text>
									</View>
									{list.containsBook && <Icon as={Check} size={20} className="text-foreground-brand" />}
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
				</Pressable>
			</Pressable>
		</Modal>
	)
}
