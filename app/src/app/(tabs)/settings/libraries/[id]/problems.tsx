import { useLocalSearchParams } from 'expo-router'

import { errorMessage } from '~/api/fetcher'
import { BookStatus, useLibrariesGet, useLibraryIssuesRescan } from '~/api/generated'
import { IssueList, useRefreshIssues } from '~/components/IssueList'
import { Screen } from '~/components/Screen'
import { Button, Text } from '~/components/ui'

/** Files that couldn't be read. Fix or replace the file, then "Rescan" checks it right away. */
export default function ProblemsScreen() {
	const { id } = useLocalSearchParams<{ id: string }>()
	const library = useLibrariesGet(id)
	const refresh = useRefreshIssues()
	const rescan = useLibraryIssuesRescan({ mutation: { onSuccess: refresh } })

	return (
		<Screen title="Problems" backTo={`/settings/libraries/${id}`} backLabel={library.data?.name ?? 'Library'}>
			<Text className="text-foreground-muted">
				These files couldn't be read, so they're hidden. Replace or repair the file, then rescan it.
			</Text>
			{rescan.isError && <Text className="text-fill-danger">{errorMessage(rescan.error)}</Text>}
			{rescan.data && rescan.data.status !== BookStatus.Ready && (
				<Text className="text-fill-danger">Still can't read “{rescan.data.title}”: {rescan.data.errorMessage}</Text>
			)}
			<IssueList
				libraryId={id}
				status={BookStatus.Error}
				action={(issue) => (
					<Button
						variant="outline"
						size="sm"
						onPress={() => rescan.mutate({ libraryId: id, bookId: issue.id! })}
						disabled={rescan.isPending}
					>
						<Text>Rescan</Text>
					</Button>
				)}
			/>
		</Screen>
	)
}
