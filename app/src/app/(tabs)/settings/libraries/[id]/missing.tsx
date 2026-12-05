import { useLocalSearchParams } from 'expo-router'

import { BookStatus, useLibrariesGet, useLibraryIssuesRemoveAllMissing, useLibraryIssuesRemoveMissing } from '~/api/generated'
import { IssueList, useRefreshIssues } from '~/components/IssueList'
import { Screen } from '~/components/Screen'
import { Button, Text } from '~/components/ui'
import { confirm } from '~/lib/confirm'

/** Books whose files are gone. They stay (hidden) until removed, in case a drive was just unplugged. */
export default function MissingBooksScreen() {
	const { id } = useLocalSearchParams<{ id: string }>()
	const library = useLibrariesGet(id)
	const refresh = useRefreshIssues()
	const removeOne = useLibraryIssuesRemoveMissing({ mutation: { onSuccess: refresh } })
	const removeAll = useLibraryIssuesRemoveAllMissing({ mutation: { onSuccess: refresh } })

	const confirmRemoveAll = async () => {
		const ok = await confirm(
			'Remove all missing books?',
			'They are removed from the server. If the files come back, the next scan adds them again.',
			'Remove all',
		)
		if (ok) {
			removeAll.mutate({ libraryId: id })
		}
	}

	return (
		<Screen
			title="Missing books"
			backTo={`/settings/libraries/${id}`}
			backLabel={library.data?.name ?? 'Library'}
			actions={
				<Button variant="destructive" size="sm" onPress={confirmRemoveAll} disabled={removeAll.isPending}>
					<Text>Remove all</Text>
				</Button>
			}
		>
			<Text className="text-foreground-muted">
				These files were in the folder before but are gone now. They're hidden from everyone. If a drive was
				only disconnected, they come back on the next scan.
			</Text>
			<IssueList
				libraryId={id}
				status={BookStatus.Missing}
				action={(issue) => (
					<Button
						variant="outline"
						size="sm"
						onPress={() => removeOne.mutate({ libraryId: id, bookId: issue.id! })}
						disabled={removeOne.isPending}
					>
						<Text>Remove</Text>
					</Button>
				)}
			/>
		</Screen>
	)
}
