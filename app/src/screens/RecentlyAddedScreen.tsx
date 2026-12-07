import { BookSort, useBooksListInfinite } from '~/api/generated'
import { BookCard } from '~/components/browse/Cards'
import { CoverGrid } from '~/components/browse/CoverGrid'
import { ScreenHeader } from '~/components/Screen'
import { Text } from '~/components/ui'

/** Home's "Recently added", in full: every book, newest first. */
export default function RecentlyAddedScreen() {
	const books = useBooksListInfinite(
		{ sort: BookSort.Added, descending: true, limit: 60 },
		{ query: { initialPageParam: undefined, getNextPageParam: (page) => page.nextCursor ?? undefined } },
	)
	const items = books.data?.pages.flatMap((page) => page.items ?? []) ?? []

	return (
		<CoverGrid
			items={items}
			keyOf={(item) => item.id!}
			renderItem={(item) => <BookCard book={item} subtitle={item.seriesName} />}
			header={<ScreenHeader title="Recently added" backTo="/" backLabel="Home" />}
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
