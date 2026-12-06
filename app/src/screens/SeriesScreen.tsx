import { useQueryClient } from '@tanstack/react-query'
import { router, useLocalSearchParams } from 'expo-router'
import { BookOpen, CircleCheck, RotateCcw } from 'lucide-react-native'
import { useState } from 'react'
import { View } from 'react-native'

import { errorMessage } from '~/api/fetcher'
import { BookSort, type SeriesDetailDto, seriesMarkRead, seriesMarkUnread, useBooksListInfinite, useSeriesGet } from '~/api/generated'
import { BookCard } from '~/components/browse/Cards'
import { Cover } from '~/components/browse/Cover'
import { CoverGrid } from '~/components/browse/CoverGrid'
import { MarkButtons } from '~/components/browse/MarkButtons'
import { SelectButtons, SelectionProvider, useSelection } from '~/components/browse/Selection'
import { EditableTags } from '~/components/browse/Tags'
import { ScreenHeader } from '~/components/Screen'
import { Button, Icon, Text } from '~/components/ui'
import { confirm } from '~/lib/confirm'
import { count } from '~/lib/format'
import { useBrowseHref } from '~/lib/useBrowseHref'

/** A series: its cover and details, then its books in reading order. */
export default function SeriesScreen() {
	const { id } = useLocalSearchParams<{ id: string }>()
	const series = useSeriesGet(id)
	const books = useBooksListInfinite(
		{ seriesId: id, sort: BookSort.Number, limit: 60 },
		{ query: { initialPageParam: undefined, getNextPageParam: (page) => page.nextCursor ?? undefined } },
	)
	const items = books.data?.pages.flatMap((page) => page.items ?? []) ?? []
	const data = series.data
	const href = useBrowseHref()
	const selection = useSelection()

	return (
		<View className="flex-1">
			<SelectionProvider value={selection.value}>
				<CoverGrid
					items={items}
					keyOf={(book) => book.id!}
					renderItem={(book) => (
						<BookCard book={book} subtitle={book.number && !book.title?.includes(book.number) ? `#${book.number}` : undefined} />
					)}
					header={
						<View className="gap-4 pb-2">
							<ScreenHeader title="" backTo={href.root} actions={<SelectButtons selection={selection} allIds={items.map((book) => book.id!)} />} />
							{series.isError && <Text className="text-fill-danger">This series isn't available.</Text>}
							{data && (
								<View className="flex-row gap-4">
									<View className="w-28 tablet:w-40">
										<Cover thumbnail={data.cover} title={data.name ?? ''} detail />
									</View>
									<View className="flex-1 justify-end gap-1">
										<Text size="2xl" className="font-bold">
											{data.name}
										</Text>
										<Text className="text-foreground-muted">
											{[data.libraryName, count(data.bookCount, 'book')].filter(Boolean).join(' · ')}
										</Text>
										{data.summary && (
											<Text size="sm" className="text-foreground-muted" numberOfLines={4}>
												{data.summary}
											</Text>
										)}
									</View>
								</View>
							)}
							{data && <ReadButtons series={data} />}
							{data && <MarkButtons target="series" id={data.id!} favorite={data.favorite} wantToRead={data.wantToRead} />}
							{data && <EditableTags target="series" id={data.id!} tags={data.tags ?? []} />}
						</View>
					}
					isLoading={books.isLoading}
					hasNextPage={books.hasNextPage}
					isFetchingNextPage={books.isFetchingNextPage}
					fetchNextPage={books.fetchNextPage}
					refreshing={books.isRefetching && !books.isFetchingNextPage}
					onRefresh={() => {
						series.refetch()
						books.refetch()
					}}
				/>
			</SelectionProvider>
			{selection.bar}
		</View>
	)
}

/** "Continue #3" (or "Read" to start), and "Mark all read", or "Mark all unread" once everything is read. */
function ReadButtons({ series }: { series: SeriesDetailDto }) {
	const queryClient = useQueryClient()
	const [busy, setBusy] = useState(false)
	const [error, setError] = useState<string>()
	const next = series.continue
	const allRead = !!series.bookCount && series.finishedCount === series.bookCount

	const mark = async (read: boolean) => {
		if (!read && !(await confirm('Mark all unread?', `Your progress in all ${series.bookCount} books of ${series.name} is removed. Reading stats stay.`, 'Mark unread'))) {
			return
		}
		setBusy(true)
		setError(undefined)
		try {
			await (read ? seriesMarkRead(series.id!) : seriesMarkUnread(series.id!))
			// Progress shows on Home, lists and this page
			queryClient.invalidateQueries()
		} catch (e) {
			setError(errorMessage(e))
		} finally {
			setBusy(false)
		}
	}

	return (
		<View className="gap-2">
			<View className="flex-row flex-wrap gap-2">
				{next && (
					<Button variant="brand" onPress={() => router.push(`/read/${next.bookId}`)} className="max-w-full flex-row gap-2">
						<Icon as={BookOpen} size={18} className="text-foreground-on-fill" />
						<Text numberOfLines={1} className="shrink">
							{`${next.started ? 'Continue' : 'Read'} ${next.number ? `#${next.number}` : next.title}`}
						</Text>
					</Button>
				)}
				<Button variant="outline" onPress={() => mark(!allRead)} disabled={busy} className="flex-row gap-2">
					<Icon as={allRead ? RotateCcw : CircleCheck} size={18} className="text-foreground" />
					<Text>{allRead ? 'Mark all unread' : 'Mark all read'}</Text>
				</Button>
			</View>
			{error && <Text className="text-fill-danger">{error}</Text>}
		</View>
	)
}
