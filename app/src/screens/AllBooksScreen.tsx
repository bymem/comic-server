import type { Href } from 'expo-router'
import { useState } from 'react'
import { View } from 'react-native'

import { BookSort, useBooksListInfinite } from '~/api/generated'
import { BookCard } from '~/components/browse/Cards'
import { CoverGrid } from '~/components/browse/CoverGrid'
import { ScreenHeader } from '~/components/Screen'
import { Segmented } from '~/components/Segmented'
import { Text } from '~/components/ui'

const sortOptions = [
	{ value: 'name', label: 'A–Z' },
	{ value: 'added', label: 'Newest' },
] as const

type Props = {
	/** The sort it opens with: Home's "Recently added" opens it newest first. */
	initialSort?: 'name' | 'added'
	backTo: Href
	backLabel: string
}

/** Every book in every library, as a cover grid: A–Z or newest first. */
export default function AllBooksScreen({ initialSort = 'name', backTo, backLabel }: Props) {
	const [sort, setSort] = useState(initialSort)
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
				<View className="gap-3">
					<ScreenHeader title="Books" backTo={backTo} backLabel={backLabel} />
					<View className="w-48 self-end">
						<Segmented options={sortOptions} value={sort} onChange={setSort} />
					</View>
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
