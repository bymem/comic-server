import { type Href, router } from 'expo-router'
import { BookCopy, Layers, LibraryBig } from 'lucide-react-native'
import { ActivityIndicator, View } from 'react-native'

import { errorMessage } from '~/api/fetcher'
import { SeriesSort, useLibrariesList, useSeriesList } from '~/api/generated'
import { SeriesCard } from '~/components/browse/Cards'
import { CoverRow } from '~/components/browse/CoverRow'
import { ListGroup, ListRow } from '~/components/List'
import { Screen } from '~/components/Screen'
import { Text } from '~/components/ui'
import { count } from '~/lib/format'

/** Library tab: every book, every series, each library, and the newest series. */
export default function LibrariesScreen() {
	const libraries = useLibrariesList()
	const newest = useSeriesList({ sort: SeriesSort.Added, descending: true, limit: 20 })
	const all = libraries.data ?? []
	const bookCount = all.reduce((sum, library) => sum + (library.bookCount ?? 0), 0)
	const seriesCount = all.reduce((sum, library) => sum + (library.seriesCount ?? 0), 0)

	return (
		<Screen
			title="Library"
			onRefresh={() => {
				libraries.refetch()
				newest.refetch()
			}}
			refreshing={libraries.isRefetching}
		>
			{libraries.isLoading && <ActivityIndicator />}
			{libraries.isError && <Text className="text-fill-danger">{errorMessage(libraries.error)}</Text>}
			{libraries.data?.length === 0 && <Text className="text-foreground-muted">There are no libraries yet.</Text>}
			{all.length > 0 && (
				<View className="gap-8">
					<ListGroup>
						<ListRow label="Books" icon={BookCopy} value={String(bookCount)} onPress={() => router.push('/library/books')} />
						<ListRow label="Series" icon={Layers} value={String(seriesCount)} onPress={() => router.push('/library/series')} />
					</ListGroup>
					<ListGroup title="Libraries">
						{all.map((library) => (
							<ListRow
								key={library.id}
								label={library.name ?? ''}
								icon={LibraryBig}
								description={`${count(library.seriesCount, 'series', 'series')} · ${count(library.bookCount, 'book')}`}
								onPress={() => router.push(`/library/${library.id}` as Href)}
							/>
						))}
					</ListGroup>
					<CoverRow
						title="Recently added series"
						onTitlePress={() => router.push('/library/series?sort=added')}
						items={newest.data?.items ?? []}
						keyOf={(item) => item.id!}
						renderItem={(item, width) => <SeriesCard series={item} width={width} />}
					/>
				</View>
			)}
		</Screen>
	)
}
