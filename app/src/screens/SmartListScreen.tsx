import { router, useLocalSearchParams } from 'expo-router'
import { Pencil, Pin } from 'lucide-react-native'
import { View } from 'react-native'

import { type SmartListItemDto, useSmartListsBooksInfinite, useSmartListsGet } from '~/api/generated'
import { ActiveFilters, useBrowseFilter } from '~/components/browse/BrowseFilter'
import { BrowseToolbar, PhoneActions } from '~/components/browse/BrowseToolbar'
import { BookCard } from '~/components/browse/Cards'
import { CoverGrid } from '~/components/browse/CoverGrid'
import { BookRow } from '~/components/browse/Rows'
import { SelectMenuItem, SelectionProvider, useSelection } from '~/components/browse/Selection'
import { MenuItem } from '~/components/MenuButton'
import { ScreenHeader } from '~/components/Screen'
import { Text } from '~/components/ui'
import { useSmartListPins } from '~/hooks/useSmartListPins'
import { count } from '~/lib/format'
import { useBrowseHref } from '~/lib/useBrowseHref'
import { useDesktopLayout } from '~/lib/useDesktopLayout'
import { useBrowseView } from '~/stores/browseView'
import { Pressable } from '~/components/ui/pressable'

/** A heading before each group, or a book. */
type Item = { heading: string; groupId?: string | null; key: string } | { book: SmartListItemDto; key: string }

/** A smart list's books (spec 6.4), grouped and sorted by the server; pin to Home, edit, select. */
export default function SmartListScreen() {
	const { id } = useLocalSearchParams<{ id: string }>()
	const list = useSmartListsGet(id)
	const desktop = useDesktopLayout()
	const layout = useBrowseView((state) => state.layout)
	const table = desktop && layout === 'table'
	// Desktop: the toolbar's search and filters narrow the list (its own rules decide the order)
	const filter = useBrowseFilter()
	const books = useSmartListsBooksInfinite(id, { limit: 60, ...filter.params }, { query: { initialPageParam: undefined, getNextPageParam: (page) => page.nextCursor ?? undefined } })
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
					table={table}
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
						) : table ? (
							<BookRow book={item.book.book!} showSeries={!(grouped && data?.grouping === 'Series')} />
						) : (
							<BookCard book={item.book.book!} subtitle={grouped && data?.grouping === 'Series' ? undefined : item.book.book!.seriesName} />
						)
					}
					header={
						<View className="gap-3">
							<ScreenHeader
								title={data?.name ?? ''}
								subtitle={total != null ? `${count(total, 'book')}${pinned ? ' · on Home' : ''}` : undefined}
								backTo={href.lists}
								backLabel="Lists"
								actions={
									data && (
										// Phones: with the filter button beside it (desktop: the toolbar). The list's rules decide the order
										<PhoneActions filter={desktop ? undefined : filter}>
											<MenuItem icon={Pin} label="Pin to Home" checked={pinned} onPress={() => pins.toggle(id)} />
											<MenuItem icon={Pencil} label="Edit list" onPress={() => router.push(href.list(`smart/${id}/edit`))} />
											<SelectMenuItem selection={selection} allIds={results.map((item) => item.book!.id!)} />
										</PhoneActions>
									)
								}
							/>
							{list.isError && <Text className="text-fill-danger">This smart list isn't available.</Text>}
							{data?.description && <Text className="text-foreground-muted">{data.description}</Text>}
							{desktop ? <BrowseToolbar filter={filter} /> : <ActiveFilters filter={filter} />}
						</View>
					}
					empty={<Text className="px-2 text-foreground-muted">{filter.count || filter.params.search ? 'Nothing matches.' : 'No books match this smart list.'}</Text>}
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
