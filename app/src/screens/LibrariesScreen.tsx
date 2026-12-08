import { type Href, router } from 'expo-router'
import { LibraryBig } from 'lucide-react-native'
import { ActivityIndicator } from 'react-native'

import { errorMessage } from '~/api/fetcher'
import { useLibrariesList } from '~/api/generated'
import { ListGroup, ListRow } from '~/components/List'
import { Screen } from '~/components/Screen'
import { Text } from '~/components/ui'
import { count } from '~/lib/format'

/** Library → Libraries: each library with its counts; each opens its series. */
export default function LibrariesScreen() {
	const libraries = useLibrariesList()

	return (
		<Screen title="Libraries" backTo="/library" backLabel="Library" onRefresh={libraries.refetch} refreshing={libraries.isRefetching}>
			{libraries.isLoading && <ActivityIndicator />}
			{libraries.isError && <Text className="text-fill-danger">{errorMessage(libraries.error)}</Text>}
			{libraries.data?.length === 0 && <Text className="text-foreground-muted">There are no libraries yet.</Text>}
			{!!libraries.data?.length && (
				<ListGroup plain>
					{libraries.data.map((library) => (
						<ListRow
							key={library.id}
							label={library.name ?? ''}
							icon={LibraryBig}
							description={`${count(library.seriesCount, 'series', 'series')} · ${count(library.bookCount, 'book')}`}
							onPress={() => router.push(`/library/${library.id}` as Href)}
						/>
					))}
				</ListGroup>
			)}
		</Screen>
	)
}
