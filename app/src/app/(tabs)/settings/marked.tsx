import { useQueryClient } from '@tanstack/react-query'
import { HardDrive, ServerOff } from 'lucide-react-native'
import { useState } from 'react'
import { ActivityIndicator, View } from 'react-native'

import { errorMessage } from '~/api/fetcher'
import { type MarkedBookDto, markedForDeletionDelete, markedForDeletionUnmark, useMarkedForDeletionList } from '~/api/generated'
import { Cover } from '~/components/browse/Cover'
import { ListGroup, ListRow } from '~/components/List'
import { Screen } from '~/components/Screen'
import { Sheet } from '~/components/Sheet'
import { Button, Text } from '~/components/ui'
import { timeAgo } from '~/lib/format'

/**
 * Settings → Marked for deletion (admin, spec 2.7): books an admin marked, hidden for everyone. Restore one,
 * or delete it — asking each time whether the file goes from disk too.
 */
export default function MarkedForDeletionScreen() {
	const queryClient = useQueryClient()
	const list = useMarkedForDeletionList({ query: { staleTime: 0 } })
	const [deleting, setDeleting] = useState<MarkedBookDto>()
	const [error, setError] = useState<string>()

	// Restored or deleted books change every list
	const refresh = () => queryClient.invalidateQueries()

	const restore = async (book: MarkedBookDto) => {
		setError(undefined)
		try {
			await markedForDeletionUnmark({ bookIds: [book.id!] })
			refresh()
		} catch (e) {
			setError(errorMessage(e))
		}
	}

	return (
		<Screen title="Marked for deletion" backTo="/settings" backLabel="Settings" onRefresh={list.refetch} refreshing={list.isRefetching}>
			<Text className="px-1 text-foreground-muted">These books are hidden for everyone. Restore them, or delete them for good.</Text>
			{list.isLoading && <ActivityIndicator />}
			{list.data?.length === 0 && <Text className="px-1 text-foreground-muted">Nothing is marked. Mark books from their page, their long-press menu or select mode.</Text>}
			{!!list.data?.length && (
				<ListGroup>
					{list.data.map((book) => (
						<ListRow
							key={book.id}
							leading={
								<View className="w-10">
									<Cover thumbnail={book.thumbnail} title={book.title ?? ''} small />
								</View>
							}
							label={book.title ?? ''}
							description={`${book.seriesName} · ${book.libraryName} · marked ${timeAgo(book.markedAt)}${book.markedBy ? ` by ${book.markedBy}` : ''}`}
							right={
								<View className="flex-row gap-1">
									<Button variant="ghost" size="sm" onPress={() => restore(book)} aria-label={`Restore ${book.title}`}>
										<Text>Restore</Text>
									</Button>
									<Button variant="ghost" size="sm" onPress={() => setDeleting(book)} aria-label={`Delete ${book.title}`}>
										<Text className="text-fill-danger">Delete</Text>
									</Button>
								</View>
							}
						/>
					))}
				</ListGroup>
			)}
			{error && <Text className="text-fill-danger">{error}</Text>}
			{deleting && (
				<DeleteSheet
					book={deleting}
					onClose={() => setDeleting(undefined)}
					onDeleted={() => {
						setDeleting(undefined)
						refresh()
					}}
				/>
			)}
		</Screen>
	)
}

/** Asks each time (spec 2.7): delete the file from disk too, or remove the book from the server only. */
function DeleteSheet({ book, onClose, onDeleted }: { book: MarkedBookDto; onClose: () => void; onDeleted: () => void }) {
	const [busy, setBusy] = useState(false)
	const [error, setError] = useState<string>()

	const remove = async (deleteFiles: boolean) => {
		setBusy(true)
		setError(undefined)
		try {
			await markedForDeletionDelete({ bookIds: [book.id!], deleteFiles })
			onDeleted()
		} catch (e) {
			setError(errorMessage(e))
			setBusy(false)
		}
	}

	return (
		<Sheet title={`Delete “${book.title}”?`} onClose={onClose} doneLabel="Cancel">
			<ListGroup footer="Reading history is kept either way.">
				<ListRow
					icon={HardDrive}
					label="Delete the file from disk"
					description={book.canDeleteFile ? book.fileName ?? undefined : "The library's folder is read-only for the server."}
					destructive
					onPress={busy || !book.canDeleteFile ? undefined : () => remove(true)}
				/>
				<ListRow
					icon={ServerOff}
					label="Remove from the server only"
					description="The file stays; scans won't add it back."
					onPress={busy ? undefined : () => remove(false)}
				/>
			</ListGroup>
			{busy && <ActivityIndicator />}
			{error && <Text className="text-fill-danger">{error}</Text>}
		</Sheet>
	)
}
