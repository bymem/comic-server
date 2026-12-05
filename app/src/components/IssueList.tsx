import { useQueryClient } from '@tanstack/react-query'
import { ActivityIndicator, View } from 'react-native'

import { errorMessage } from '~/api/fetcher'
import { BookStatus, type LibraryIssueDto, useLibraryIssuesListInfinite } from '~/api/generated'
import { ListGroup, ListRow } from '~/components/List'
import { Button, Text } from '~/components/ui'

type Props = {
	libraryId: string
	status: typeof BookStatus.Missing | typeof BookStatus.Error
	/** The button on each row (Remove / Rescan). */
	action: (issue: LibraryIssueDto) => React.ReactNode
}

/** A library's missing or unreadable books, 50 at a time. */
export function IssueList({ libraryId, status, action }: Props) {
	const list = useLibraryIssuesListInfinite(
		libraryId,
		{ status, limit: 50 },
		{ query: { initialPageParam: undefined, getNextPageParam: (page) => page.nextCursor ?? undefined } },
	)
	const issues = list.data?.pages.flatMap((page) => page.items ?? []) ?? []

	if (list.isLoading) {
		return <ActivityIndicator />
	}
	if (list.isError) {
		return <Text className="text-fill-danger">{errorMessage(list.error)}</Text>
	}
	if (issues.length === 0) {
		return <Text className="text-foreground-muted">Nothing here.</Text>
	}

	return (
		<View className="gap-4">
			<ListGroup>
				{issues.map((issue) => (
					<ListRow
						key={issue.id}
						label={issue.title ?? issue.path ?? ''}
						description={[issue.errorMessage, issue.path].filter(Boolean).join('\n')}
						descriptionLines={6}
						right={action(issue)}
					/>
				))}
			</ListGroup>
			{list.hasNextPage && (
				<Button variant="outline" onPress={() => list.fetchNextPage()} disabled={list.isFetchingNextPage}>
					<Text>{list.isFetchingNextPage ? 'Loading…' : 'Show more'}</Text>
				</Button>
			)}
		</View>
	)
}

/** After a change: refresh the lists and the library's counts. */
export function useRefreshIssues() {
	const queryClient = useQueryClient()
	return () => queryClient.invalidateQueries()
}
