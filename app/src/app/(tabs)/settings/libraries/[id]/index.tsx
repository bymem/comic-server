import { useQueryClient } from '@tanstack/react-query'
import { router, useLocalSearchParams } from 'expo-router'
import { CircleAlert, FileQuestion, Trash2 } from 'lucide-react-native'
import { useState } from 'react'
import { ActivityIndicator, View } from 'react-native'

import { errorMessage } from '~/api/fetcher'
import {
	type LibraryDto,
	LibrarySource,
	useLibrariesDelete,
	useLibrariesGet,
	useLibrariesScan,
	useLibrariesUpdate,
} from '~/api/generated'
import { LibraryForm, type LibraryFormValues, libraryFormError, libraryFormValues, libraryRequest } from '~/components/LibraryForm'
import { ListGroup, ListRow } from '~/components/List'
import { PanelsGroup } from '~/components/PanelsStatus'
import { ProgressBar } from '~/components/ProgressBar'
import { Screen } from '~/components/Screen'
import { Button, Text } from '~/components/ui'
import { jobLabel, useJobs } from '~/hooks/useJobs'
import { confirm } from '~/lib/confirm'
import { count, timeAgo } from '~/lib/format'

/** Settings → Libraries → one library: scan state, counts, issues, settings, delete. */
export default function LibraryScreen() {
	const { id } = useLocalSearchParams<{ id: string }>()
	const library = useLibrariesGet(id)

	return (
		<Screen title={library.data?.name ?? 'Library'} backTo="/settings/libraries" backLabel="Libraries">
			{library.isLoading && <ActivityIndicator />}
			{library.isError && <Text className="text-fill-danger">{errorMessage(library.error)}</Text>}
			{/* Keyed so the form starts from the loaded values */}
			{library.data && <LibraryDetails key={library.data.id} library={library.data} />}
		</Screen>
	)
}

function LibraryDetails({ library }: { library: LibraryDto }) {
	const id = library.id!
	const queryClient = useQueryClient()
	const { activeJob, lastScan, refetch: refetchJobs } = useJobs(id)
	const job = activeJob(id)
	const last = lastScan(id)

	const scan = useLibrariesScan({ mutation: { onSuccess: () => refetchJobs() } })

	// Settings form; Save only when something changed
	const saved = libraryFormValues(library)
	const [values, setValues] = useState<LibraryFormValues>(saved)
	const dirty = JSON.stringify(values) !== JSON.stringify(saved)
	const problem = libraryFormError(values, false)
	const update = useLibrariesUpdate({ mutation: { onSuccess: () => queryClient.invalidateQueries() } })

	const remove = useLibrariesDelete({
		mutation: {
			onSuccess: () => {
				queryClient.invalidateQueries()
				router.replace('/settings/libraries')
			},
		},
	})

	const deleteLibrary = async () => {
		const ok = await confirm(
			`Delete “${library.name}”?`,
			'The library and its books are removed from the server. Your files are not touched, and reading progress is kept.',
			'Delete',
		)
		if (ok) {
			remove.mutate({ id })
		}
	}

	return (
		<>
			<ListGroup title="Scan">
				{job ? (
					<View className="gap-2 px-4 py-3">
						<Text>{jobLabel(job)}</Text>
						<ProgressBar value={job.progress ?? 0} />
						{job.message && (
							<Text size="sm" className="text-foreground-muted">
								{job.message}
							</Text>
						)}
					</View>
				) : (
					<ListRow
						label={`Last scan ${timeAgo(library.lastScannedAt)}`}
						description={last?.message ?? undefined}
						right={
							<Button variant="brand" size="sm" onPress={() => scan.mutate({ id })} disabled={scan.isPending}>
								<Text>Scan now</Text>
							</Button>
						}
					/>
				)}
			</ListGroup>
			{scan.isError && <Text className="text-fill-danger">{errorMessage(scan.error)}</Text>}

			<PanelsGroup LibraryId={id} />

			<ListGroup title="Contents">
				<ListRow label="Books" value={count(library.bookCount, 'book')} />
				<ListRow label="Series" value={count(library.seriesCount, 'series', 'series')} />
				{!!library.missingCount && (
					<ListRow
						icon={FileQuestion}
						label="Missing books"
						description="Files that are gone from the folder"
						value={String(library.missingCount)}
						onPress={() => router.push(`/settings/libraries/${id}/missing`)}
					/>
				)}
				{!!library.errorCount && (
					<ListRow
						icon={CircleAlert}
						label="Problems"
						description="Files that couldn't be read"
						value={String(library.errorCount)}
						onPress={() => router.push(`/settings/libraries/${id}/problems`)}
					/>
				)}
			</ListGroup>

			<ListGroup
				title="Folder"
				footer={
					library.isWritable
						? undefined
						: 'The server can read but not change this folder. "Delete file" for books marked for deletion needs write access; everything else works.'
				}
			>
				<ListRow label={library.path ?? ''} />
				<ListRow label="Books are" value={library.source === LibrarySource.ImageFolders ? 'Image folders' : 'Files'} />
				<ListRow label="Write access" value={library.isWritable ? 'Yes' : 'Read-only'} />
			</ListGroup>

			<ListGroup title="Settings">
				<View className="p-4">
					<LibraryForm values={values} onChange={setValues} creating={false} />
				</View>
			</ListGroup>
			{update.isError && <Text className="text-fill-danger">{errorMessage(update.error)}</Text>}
			{dirty && (
				<Button
					variant="brand"
					onPress={() => update.mutate({ id, data: libraryRequest(values) })}
					disabled={!!problem || update.isPending}
				>
					<Text>{update.isPending ? 'Saving…' : (problem ?? 'Save changes')}</Text>
				</Button>
			)}

			<ListGroup>
				<ListRow icon={Trash2} label="Delete library" destructive onPress={deleteLibrary} />
			</ListGroup>
			{remove.isError && <Text className="text-fill-danger">{errorMessage(remove.error)}</Text>}
		</>
	)
}
