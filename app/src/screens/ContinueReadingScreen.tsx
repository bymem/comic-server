import { useBooksContinueReading } from '~/api/generated'
import { BookCard } from '~/components/browse/Cards'
import { CoverGrid } from '~/components/browse/CoverGrid'
import { ScreenHeader } from '~/components/Screen'
import { Text } from '~/components/ui'

/** Every book being read, most recently read first (the server sends at most 50). Tapping one continues it. */
export default function ContinueReadingScreen() {
	const books = useBooksContinueReading({ limit: 50 })

	return (
		<CoverGrid
			items={books.data ?? []}
			keyOf={(item) => item.id!}
			renderItem={(item) => <BookCard book={item} subtitle={item.seriesName} read />}
			header={<ScreenHeader title="Continue reading" backTo="/" backLabel="Home" />}
			empty={<Text className="p-2 text-foreground-muted">Nothing being read right now.</Text>}
			isLoading={books.isLoading}
			hasNextPage={false}
			isFetchingNextPage={false}
			fetchNextPage={() => {}}
			refreshing={books.isRefetching}
			onRefresh={books.refetch}
		/>
	)
}
