import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef } from 'react'
import { ActivityIndicator, View } from 'react-native'

import { errorMessage } from '~/api/fetcher'
import { type JobDto, JobStatus, JobType, useJobsListInfinite } from '~/api/generated'
import { ListGroup, ListRow } from '~/components/List'
import { ProgressBar } from '~/components/ProgressBar'
import { Screen } from '~/components/Screen'
import { Button, Text } from '~/components/ui'
import { timeAgo } from '~/lib/format'
import { isActive, jobLabel } from '~/hooks/useJobs'

const STATUS: Record<JobStatus, string> = {
	[JobStatus.Queued]: 'Waiting',
	[JobStatus.Running]: 'Running',
	[JobStatus.Completed]: 'Done',
	[JobStatus.Failed]: 'Failed',
}

/** "1 min 5 s", "12 s" */
function duration(job: JobDto): string | undefined {
	if (!job.startedAt || !job.finishedAt) {
		return undefined
	}
	const seconds = Math.max(0, Math.round((new Date(job.finishedAt).getTime() - new Date(job.startedAt).getTime()) / 1000))
	return seconds < 60 ? `${seconds} s` : `${Math.floor(seconds / 60)} min ${seconds % 60} s`
}

/**
 * Settings → Jobs (admin, spec 2.6): scans and cover jobs of every library — running ones with progress,
 * then the history with each scan's summary. Polls every 2 s while something runs.
 */
export default function JobsScreen() {
	const queryClient = useQueryClient()
	const list = useJobsListInfinite(
		{ limit: 30 },
		{
			query: {
				initialPageParam: undefined,
				getNextPageParam: (page) => page.nextCursor ?? undefined,
				refetchInterval: (query) => (query.state.data?.pages[0]?.items?.some(isActive) ? 2000 : false),
			},
		},
	)
	const jobs = list.data?.pages.flatMap((page) => page.items ?? []) ?? []
	const running = jobs.filter(isActive)
	const done = jobs.filter((job) => !isActive(job))

	// A finished scan changes books and counts everywhere
	const anyActive = running.length > 0
	const wasActive = useRef(anyActive)
	useEffect(() => {
		if (wasActive.current && !anyActive) {
			queryClient.invalidateQueries()
		}
		wasActive.current = anyActive
	}, [anyActive, queryClient])

	const name = (job: JobDto) => `${job.type === JobType.Thumbnails ? 'Covers' : 'Scan'} · ${job.libraryName ?? 'Deleted library'}`

	return (
		<Screen title="Jobs" backTo="/settings" backLabel="Settings" onRefresh={list.refetch} refreshing={list.isRefetching}>
			{list.isLoading && <ActivityIndicator />}
			{list.isError && <Text className="text-fill-danger">{errorMessage(list.error)}</Text>}

			{running.length > 0 && (
				<ListGroup title="Running">
					{running.map((job) => (
						<View key={job.id} className="gap-2 px-4 py-3">
							<View className="flex-row justify-between gap-3">
								<Text>{name(job)}</Text>
								<Text className="text-foreground-muted">{jobLabel(job)}</Text>
							</View>
							<ProgressBar value={job.progress ?? 0} />
							{job.message && (
								<Text size="sm" className="text-foreground-muted">
									{job.message}
								</Text>
							)}
						</View>
					))}
				</ListGroup>
			)}

			{list.isSuccess && jobs.length === 0 && <Text className="px-1 text-foreground-muted">No jobs yet. Scans show up here when they start.</Text>}

			{done.length > 0 && (
				<ListGroup title="History">
					{done.map((job) => (
						<ListRow
							key={job.id}
							label={name(job)}
							description={[job.message, [timeAgo(job.finishedAt ?? job.createdAt), duration(job)].filter(Boolean).join(' · ')]
								.filter(Boolean)
								.join('\n')}
							descriptionLines={4}
							right={
								<Text className={job.status === JobStatus.Failed ? 'text-fill-danger' : 'text-foreground-muted'}>
									{STATUS[job.status ?? JobStatus.Completed]}
								</Text>
							}
						/>
					))}
				</ListGroup>
			)}

			{list.hasNextPage && (
				<Button variant="outline" onPress={() => list.fetchNextPage()} disabled={list.isFetchingNextPage}>
					<Text>{list.isFetchingNextPage ? 'Loading…' : 'Show more'}</Text>
				</Button>
			)}
		</Screen>
	)
}
