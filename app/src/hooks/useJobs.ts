import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef } from 'react'

import { type JobDto, JobStatus, JobType, useJobsList } from '~/api/generated'

export const isActive = (job: JobDto) => job.status === JobStatus.Queued || job.status === JobStatus.Running

/** "Scanning…" / "Making covers…" */
export function jobLabel(job: JobDto): string {
	const action = job.type === JobType.Thumbnails ? 'Making covers' : 'Scanning'
	return job.status === JobStatus.Queued ? `${action} (waiting)` : `${action}…`
}

/**
 * Recent jobs (one library or all). Polls every 2 s while one is queued or running, not at all otherwise
 * (spec 2.3). When the last active job finishes, everything is refetched so counts and books update.
 */
export function useJobs(libraryId?: string) {
	const queryClient = useQueryClient()
	const query = useJobsList(
		{ libraryId, limit: 20 },
		{ query: { refetchInterval: (q) => (q.state.data?.items?.some(isActive) ? 2000 : false) } },
	)

	const jobs = query.data?.items ?? []
	const anyActive = jobs.some(isActive)
	const wasActive = useRef(anyActive)
	useEffect(() => {
		if (wasActive.current && !anyActive) {
			queryClient.invalidateQueries()
		}
		wasActive.current = anyActive
	}, [anyActive, queryClient])

	return {
		jobs,
		/** The running/queued job of a library (scans first). */
		activeJob: (id?: string) =>
			jobs.filter((job) => isActive(job) && (!id || job.libraryId === id)).sort((a) => (a.type === JobType.Scan ? -1 : 1))[0],
		/** The newest finished scan of a library. */
		lastScan: (id?: string) =>
			jobs.find((job) => job.type === JobType.Scan && !isActive(job) && (!id || job.libraryId === id)),
		refetch: query.refetch,
	}
}
