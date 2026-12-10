import { View } from 'react-native'

import { useBooksContinueReading } from '~/api/generated'
import { ActiveFilters, useBrowseFilter } from '~/components/browse/BrowseFilter'
import { BrowseToolbar, PhoneActions } from '~/components/browse/BrowseToolbar'
import { BookCard } from '~/components/browse/Cards'
import { CoverGrid } from '~/components/browse/CoverGrid'
import { BookRow } from '~/components/browse/Rows'
import { ScreenHeader } from '~/components/Screen'
import { Text } from '~/components/ui'
import { useDesktopLayout } from '~/lib/useDesktopLayout'
import { useBrowseView } from '~/stores/browseView'

/** Every book being read, most recently read first (the server sends at most 50). Tapping one continues it. */
export default function ContinueReadingScreen() {
	const desktop = useDesktopLayout()
	const layout = useBrowseView((state) => state.layout)
	const table = desktop && layout === 'table'
	// Desktop: the toolbar's search and filters (no sort: most recently read first is the point)
	const filter = useBrowseFilter()
	const books = useBooksContinueReading({ limit: 50, ...filter.params })

	return (
		<CoverGrid
			items={books.data ?? []}
			keyOf={(item) => item.id!}
			table={table}
			renderItem={(item) => (table ? <BookRow book={item} showSeries /> : <BookCard book={item} subtitle={item.seriesName} read />)}
			header={
				<View className="gap-4">
					<ScreenHeader title="Continue reading" backTo="/" backLabel="Home" actions={!desktop && <PhoneActions filter={filter} />} />
					{desktop ? <BrowseToolbar filter={filter} /> : <ActiveFilters filter={filter} />}
				</View>
			}
			empty={<Text className="p-2 text-foreground-muted">{filter.count || filter.params.search ? 'Nothing matches.' : 'Nothing being read right now.'}</Text>}
			isLoading={books.isLoading}
			hasNextPage={false}
			isFetchingNextPage={false}
			fetchNextPage={() => {}}
			refreshing={books.isRefetching}
			onRefresh={books.refetch}
		/>
	)
}
