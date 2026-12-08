import type { Href } from 'expo-router'
import { useState } from 'react'

import { BookSort, useBooksListInfinite, useLibrariesList } from '~/api/generated'
import { BookCard } from '~/components/browse/Cards'
import { CoverGrid } from '~/components/browse/CoverGrid'
import { type SortValue, SortMenu } from '~/components/browse/SortMenu'
import { ScreenHeader } from '~/components/Screen'
import { Text } from '~/components/ui'
import { count } from '~/lib/format'

type Props = {
	/** The sort it opens with: Home's "Recently added" opens it newest first. */
	initialSort?: SortValue
	backTo: Href
	backLabel: string
}

/** Every book in every library, as a cover grid: A–Z or newest first. */
export default function AllBooksScreen({ initialSort = 'name', backTo, backLabel }: Props) {
	const [sort, setSort] = useState(initialSort)
	// Totals of every library the user can see (the list pages have no count of their own)
	const libraries = useLibrariesList()
	const books = useBooksListInfinite(
		{ sort: sort === 'name' ? BookSort.Title : BookSort.Added, descending: sort === 'added', limit: 60 },
		{ query: { initialPageParam: undefined, getNextPageParam: (page) => page.nextCursor ?? undefined } },
	)
	const items = books.data?.pages.flatMap((page) => page.items ?? []) ?? []

	return (
		<CoverGrid
			items={items}
			keyOf={(item) => item.id!}
			renderItem={(item) => <BookCard book={item} subtitle={item.seriesName} />}
			header={
				<ScreenHeader
					title="Books"
					backTo={backTo}
					backLabel={backLabel}
					subtitle={libraries.data ? count(libraries.data.reduce((sum, library) => sum + (library.bookCount ?? 0), 0), 'book', 'books') : ' '}
					actions={<SortMenu value={sort} onChange={setSort} />}
				/>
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
