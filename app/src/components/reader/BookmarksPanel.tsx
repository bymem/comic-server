import { useQueryClient } from '@tanstack/react-query'
import { Trash2 } from 'lucide-react-native'
import { useState } from 'react'
import { ActivityIndicator, Pressable, View } from 'react-native'

import { type BookmarkDto, bookmarksDelete, getBookmarksListQueryKey, useBookmarksList } from '~/api/generated'
import { Button, Icon, RawInput, Text } from '~/components/ui'

type Props = {
	bookId: string
	/** Text of the add button, e.g. "Bookmark page 8". */
	addLabel: string
	/** Saves a bookmark for the current spot. */
	onAdd: (label: string | undefined) => Promise<unknown>
	onOpen: (bookmark: BookmarkDto) => void
	/** How a bookmark is named in the list, e.g. "Page 8". */
	describe: (bookmark: BookmarkDto) => string
}

/** The book's bookmarks: add one for the current page (with an optional label), jump to one, delete (spec 4.8). */
export function BookmarksPanel({ bookId, addLabel, onAdd, onOpen, describe }: Props) {
	const queryClient = useQueryClient()
	// Always fresh when the panel opens (bookmarks may have been added on another device)
	const bookmarks = useBookmarksList(bookId, { query: { staleTime: 0 } })
	const [label, setLabel] = useState('')
	const refresh = () => queryClient.invalidateQueries({ queryKey: getBookmarksListQueryKey(bookId) })

	const add = async () => {
		await onAdd(label.trim() || undefined)
		setLabel('')
		refresh()
	}

	return (
		<>
			<View className="gap-2">
				<RawInput value={label} onChangeText={setLabel} placeholder="Label (optional)" aria-label="Bookmark label" onSubmitEditing={add} />
				<Button variant="brand" onPress={add}>
					<Text>{addLabel}</Text>
				</Button>
			</View>

			{bookmarks.isLoading && <ActivityIndicator />}
			{bookmarks.data?.length === 0 && <Text className="text-foreground-muted">No bookmarks in this book yet.</Text>}
			{!!bookmarks.data?.length && (
				<View className="squircle overflow-hidden rounded-xl bg-background-surface">
					{bookmarks.data.map((bookmark, index) => (
						<View key={bookmark.id} className={`flex-row items-center ${index > 0 ? 'border-t border-edge' : ''}`}>
							<Pressable onPress={() => onOpen(bookmark)} className="min-h-12 flex-1 justify-center px-4 py-2" role="button">
								<Text className="font-medium">{describe(bookmark)}</Text>
								{bookmark.label && (
									<Text size="sm" className="text-foreground-muted">
										{bookmark.label}
									</Text>
								)}
							</Pressable>
							<Pressable
								onPress={async () => {
									await bookmarksDelete(bookmark.id!)
									refresh()
								}}
								className="h-12 w-12 items-center justify-center"
								aria-label={`Delete bookmark on ${describe(bookmark).replace(/^Page /, 'page ')}`}
								role="button"
							>
								<Icon as={Trash2} size={18} className="text-foreground-muted" />
							</Pressable>
						</View>
					))}
				</View>
			)}
		</>
	)
}
