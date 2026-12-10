import type { Href } from 'expo-router'
import { View } from 'react-native'

import { BookSort, useBooksListInfinite, useLibrariesList } from '~/api/generated'
import { useBrowseFilter } from '~/components/browse/BrowseFilter'
import { BrowseToolbar, type SortField, useSort } from '~/components/browse/BrowseToolbar'
import { BookCard } from '~/components/browse/Cards'
import { CoverGrid } from '~/components/browse/CoverGrid'
import { BookRow } from '~/components/browse/Rows'
import { type SortValue, SortMenu } from '~/components/browse/SortMenu'
import { ScreenHeader } from '~/components/Screen'
import { Text } from '~/components/ui'
import { count } from '~/lib/format'
import { useDesktopLayout } from '~/lib/useDesktopLayout'
import { useBrowseView } from '~/stores/browseView'

type Props = {
	/** The sort it opens with: Home's "Recently added" opens it newest first. */
	initialSort?: SortValue
	backTo: Href
	backLabel: string
}

const sorts: SortField<BookSort>[] = [
	{ value: BookSort.Title, label: 'Title' },
	{ value: BookSort.Added, label: 'Date added', descending: true },
]

/** Every book in every library, as a cover grid: A–Z or newest first. */
export default function AllBooksScreen({ initialSort = 'name', backTo, backLabel }: Props) {
	const { sort, setSort, pick } = useSort(sorts, initialSort === 'added' ? BookSort.Added : BookSort.Title)
	const desktop = useDesktopLayout()
	const filter = useBrowseFilter()
	const layout = useBrowseView((state) => state.layout)
	const table = desktop && layout === 'table'
	// Totals of every library the user can see (the list pages have no count of their own)
	const libraries = useLibrariesList()
	const books = useBooksListInfinite(
		{ sort: sort.by, descending: sort.descending, limit: 60, ...filter.params },
		{ query: { initialPageParam: undefined, getNextPageParam: (page) => page.nextCursor ?? undefined } },
	)
	const items = books.data?.pages.flatMap((page) => page.items ?? []) ?? []

	return (
		<CoverGrid
			items={items}
			keyOf={(item) => item.id!}
			table={table}
			renderItem={(item) => (table ? <BookRow book={item} showSeries /> : <BookCard book={item} subtitle={item.seriesName} />)}
			header={
				<View className="gap-4">
					<ScreenHeader
						title="Books"
						backTo={backTo}
						backLabel={backLabel}
						subtitle={libraries.data ? count(libraries.data.reduce((sum, library) => sum + (library.bookCount ?? 0), 0), 'book', 'books') : ' '}
						actions={!desktop && <SortMenu value={sort.by === BookSort.Added ? 'added' : 'name'} onChange={(value) => pick(value === 'added' ? BookSort.Added : BookSort.Title)} />}
					/>
					{desktop && <BrowseToolbar fields={sorts} sort={sort} onSort={setSort} filter={filter} />}
				</View>
			}
			empty={<Text className="p-2 text-foreground-muted">No books yet.</Text>}
			isLoading={books.isLoading}
			hasNextPage={books.hasNextPage}
			isFetchingNextPage={books.isFetchingNextPage}
			fetchNextPage={books.fetchNextPage}
			refreshing={books.isRefetching && !books.isFetchingNextPage}
			onRefresh={books.refetch}
		/>
	)
}
