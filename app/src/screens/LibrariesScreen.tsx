import { type Href, router } from 'expo-router'
import { ActivityIndicator } from 'react-native'

import { errorMessage } from '~/api/fetcher'
import { type LibraryDto, SeriesSort, useLibrariesList, useSeriesList } from '~/api/generated'
import { CoverCard, maxCardCovers } from '~/components/browse/CoverCard'
import { Screen } from '~/components/Screen'
import { Text } from '~/components/ui'
import { TVFirstFocus } from '~/lib/tvFirstFocus'

/** Library → Libraries: a big card per library with its newest series' covers; each opens its series. */
export default function LibrariesScreen() {
	const libraries = useLibrariesList()

	return (
		<Screen title="Libraries" backTo="/library" backLabel="Library" onRefresh={libraries.refetch} refreshing={libraries.isRefetching}>
			{libraries.isLoading && <ActivityIndicator />}
			{libraries.isError && <Text className="text-fill-danger">{errorMessage(libraries.error)}</Text>}
			{libraries.data?.length === 0 && <Text className="text-foreground-muted">There are no libraries yet.</Text>}
			{libraries.data?.map((library, at) => (
				// TV: the page opens with the remote on the first library
				<TVFirstFocus key={library.id} when={at === 0}>
					<LibraryCard library={library} />
				</TVFirstFocus>
			))}
		</Screen>
	)
}

/** A library's card: its newest series' covers. */
function LibraryCard({ library }: { library: LibraryDto }) {
	const newest = useSeriesList({ libraryId: library.id, sort: SeriesSort.Added, descending: true, limit: maxCardCovers })
	const covers = (newest.data?.items ?? []).map((series) => ({ key: series.id!, title: series.name ?? '', thumbnail: series.cover }))
	return <CoverCard title={library.name ?? ''} covers={covers} onPress={() => router.push(`/library/${library.id}` as Href)} />
}
