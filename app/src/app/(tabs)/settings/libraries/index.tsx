import { router } from 'expo-router'
import { Plus } from 'lucide-react-native'
import { ActivityIndicator, View } from 'react-native'

import { errorMessage } from '~/api/fetcher'
import { type LibraryDto, useLibrariesList } from '~/api/generated'
import { ListGroup, ListRow } from '~/components/List'
import { ProgressBar } from '~/components/ProgressBar'
import { Screen } from '~/components/Screen'
import { Button, Icon, Text } from '~/components/ui'
import { jobLabel, useJobs } from '~/hooks/useJobs'
import { count, timeAgo } from '~/lib/format'

/** Settings → Libraries (admin): every library with its counts and scan state. */
export default function LibrariesScreen() {
	const libraries = useLibrariesList()
	const { activeJob } = useJobs()

	return (
		<Screen
			title="Libraries"
			backTo="/settings"
			backLabel="Settings"
		>
			{libraries.isLoading && <ActivityIndicator />}
			{libraries.isError && <Text className="text-fill-danger">{errorMessage(libraries.error)}</Text>}
			{libraries.data?.length === 0 && (
				<Text className="text-foreground-muted">No libraries yet. Add the folder with your comics, manga or books.</Text>
			)}

			{!!libraries.data?.length && (
				<ListGroup>
					{libraries.data.map((library) => {
						const job = activeJob(library.id)
						return (
							<ListRow
								key={library.id}
								label={library.name ?? ''}
								description={job ? undefined : summary(library)}
								right={
									job && (
										<View className="w-40 gap-1">
											<Text size="xs" className="text-foreground-muted">
												{jobLabel(job)}
											</Text>
											<ProgressBar value={job.progress ?? 0} />
										</View>
									)
								}
								onPress={() => router.push(`/settings/libraries/${library.id}`)}
							/>
						)
					})}
				</ListGroup>
			)}
			{/* Under the list, like Add user on the Users page */}
			{!libraries.isLoading && (
				<Button variant="outline" onPress={() => router.push('/settings/libraries/new')} className="flex-row gap-2 self-start">
					<Icon as={Plus} size={18} className="text-foreground" />
					<Text>Add library</Text>
				</Button>
			)}
		</Screen>
	)
}

/** "1,234 books · 56 series · scanned 2 h ago · 3 problems" */
function summary(library: LibraryDto): string {
	const parts = [count(library.bookCount, 'book'), count(library.seriesCount, 'series', 'series'), `scanned ${timeAgo(library.lastScannedAt)}`]
	if (library.missingCount) {
		parts.push(`${library.missingCount} missing`)
	}
	if (library.errorCount) {
		parts.push(count(library.errorCount, 'problem'))
	}
	return parts.join(' · ')
}
