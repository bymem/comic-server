import { router, useLocalSearchParams } from 'expo-router'
import { Pin, PinOff } from 'lucide-react-native'
import { Pressable, View } from 'react-native'

import { type SmartListItemDto, useSmartListsBooksInfinite, useSmartListsGet } from '~/api/generated'
import { BookCard } from '~/components/browse/Cards'
import { CoverGrid } from '~/components/browse/CoverGrid'
import { SelectMenuItem, SelectionProvider, useSelection } from '~/components/browse/Selection'
import { MoreMenu } from '~/components/MenuButton'
import { ScreenHeader } from '~/components/Screen'
import { Button, Icon, Text } from '~/components/ui'
import { useSmartListPins } from '~/hooks/useSmartListPins'
import { count } from '~/lib/format'
import { useBrowseHref } from '~/lib/useBrowseHref'

/** A heading before each group, or a book. */
type Item = { heading: string; groupId?: string | null; key: string } | { book: SmartListItemDto; key: string }

/** A smart list's books (spec 6.4), grouped and sorted by the server; pin to Home, edit, select. */
export default function SmartListScreen() {
	const { id } = useLocalSearchParams<{ id: string }>()
	const list = useSmartListsGet(id)
	const books = useSmartListsBooksInfinite(id, { limit: 60 }, { query: { initialPageParam: undefined, getNextPageParam: (page) => page.nextCursor ?? undefined } })
	const pins = useSmartListPins()
	const selection = useSelection()
	const href = useBrowseHref()
	const data = list.data

	const results = books.data?.pages.flatMap((page) => page.items ?? []) ?? []
	const total = books.data?.pages[0]?.total
	const grouped = !!data && data.grouping !== 'None'

	// Group headings where the group changes (the server sends books group by group)
	const items: Item[] = []
	results.forEach((item, index) => {
		if (grouped && (index === 0 || results[index - 1].groupId !== item.groupId)) {
			items.push({ heading: item.group ?? '', groupId: item.groupId, key: `h${item.groupId}-${index}` })
		}
		items.push({ book: item, key: `b${item.book!.id}` })
	})

	const pinned = pins.isPinned(id)

	return (
		<View className="flex-1">
			<SelectionProvider value={selection.value}>
				<CoverGrid
					items={items}
					keyOf={(item) => item.key}
					fullWidth={(item) => 'heading' in item}
					renderItem={(item) =>
						'heading' in item ? (
							<Pressable
								onPress={data?.grouping === 'Series' && item.groupId ? () => router.push(href.series(item.groupId!)) : undefined}
								className="pt-3"
								role={data?.grouping === 'Series' ? 'link' : undefined}
							>
								<Text size="lg" className="font-semibold">
									{item.heading}
								</Text>
							</Pressable>
						) : (
							<BookCard book={item.book.book!} subtitle={grouped && data?.grouping === 'Series' ? undefined : item.book.book!.seriesName} />
						)
					}
					header={
						<View className="gap-3">
							<ScreenHeader
								title={data?.name ?? ''}
								backTo={href.lists}
								backLabel="Lists"
								actions={
									<View className="flex-row items-center">
										{!selection.selecting && data && (
											<>
												<Pressable
													onPress={() => pins.toggle(id)}
													className="h-10 w-10 items-center justify-center"
													role="checkbox"
													aria-checked={pinned}
													aria-label="Pin to Home"
												>
													<Icon as={pinned ? PinOff : Pin} size={20} className="text-foreground-brand" />
												</Pressable>
												<Button variant="ghost" size="sm" onPress={() => router.push(href.list(`smart/${id}/edit`))}>
													<Text className="text-foreground-brand">Edit</Text>
												</Button>
											</>
										)}
										{/* Select books is its only item: no menu without books or while selecting */}
										{results.length > 0 && !selection.selecting && (
											<MoreMenu>
												<SelectMenuItem selection={selection} allIds={results.map((item) => item.book!.id!)} />
											</MoreMenu>
										)}
									</View>
								}
							/>
							{list.isError && <Text className="text-fill-danger">This smart list isn't available.</Text>}
							{data?.description && <Text className="text-foreground-muted">{data.description}</Text>}
							{total != null && (
								<Text size="sm" className="text-foreground-muted">
									{count(total, 'book')}
									{pinned ? ' · on Home' : ''}
								</Text>
							)}
						</View>
					}
					empty={<Text className="px-2 text-foreground-muted">No books match this smart list.</Text>}
					isLoading={books.isLoading}
					hasNextPage={books.hasNextPage}
					isFetchingNextPage={books.isFetchingNextPage}
					fetchNextPage={books.fetchNextPage}
					refreshing={books.isRefetching && !books.isFetchingNextPage}
					onRefresh={() => {
						list.refetch()
						books.refetch()
					}}
				/>
			</SelectionProvider>
			{selection.bar}
		</View>
	)
}
