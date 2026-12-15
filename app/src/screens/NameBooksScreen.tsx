import { useInfiniteQuery } from '@tanstack/react-query'
import { router, useLocalSearchParams } from 'expo-router'
import { ListPlus } from 'lucide-react-native'
import { Pressable, View } from 'react-native'

import { errorMessage } from '~/api/fetcher'
import { type SmartListItemDto, type SmartListQueryRequest, smartListsCreate, smartListsPreview } from '~/api/generated'
import { ActiveFilters, useBrowseFilter } from '~/components/browse/BrowseFilter'
import { BrowseToolbar, PhoneActions } from '~/components/browse/BrowseToolbar'
import { BookCard } from '~/components/browse/Cards'
import { CoverGrid } from '~/components/browse/CoverGrid'
import { BookRow } from '~/components/browse/Rows'
import { SelectMenuItem, SelectionProvider, useSelection } from '~/components/browse/Selection'
import { MenuItem } from '~/components/MenuButton'
import { ScreenHeader } from '~/components/Screen'
import { Text } from '~/components/ui'
import { showError } from '~/lib/confirm'
import { count } from '~/lib/format'
import { isNameField, nameFields, nameRule } from '~/lib/nameFields'
import { useBrowseHref } from '~/lib/useBrowseHref'
import { useDesktopLayout } from '~/lib/useDesktopLayout'
import { useBrowseView } from '~/stores/browseView'

/** A heading before each series, or a book. */
type Item = { heading: string; seriesId?: string | null; key: string } | { book: SmartListItemDto; key: string }

/**
 * The books with a name tapped on a book or series page (a writer, a character, a genre, a tag …) in every
 * library the user can see, by series. The same search a smart list does, so it can be saved as one.
 */
export default function NameBooksScreen() {
	const { field, name = '' } = useLocalSearchParams<{ field: string; name: string }>()
	const known = isNameField(field)
	const desktop = useDesktopLayout()
	const layout = useBrowseView((state) => state.layout)
	const table = desktop && layout === 'table'
	const filter = useBrowseFilter()
	const selection = useSelection()
	const href = useBrowseHref()

	const query: SmartListQueryRequest | undefined = known
		? { filter: { joiner: 'And', groups: [{ joiner: 'And', rules: [nameRule(field, name)] }] }, grouping: 'Series', sortBy: 'SeriesNumber', sortDescending: false }
		: undefined
	const books = useInfiniteQuery({
		queryKey: ['/api/v1/smart-lists/preview', field, name, filter.params],
		queryFn: ({ pageParam }) => smartListsPreview(query!, { after: pageParam, limit: 60, ...filter.params }),
		initialPageParam: undefined as string | undefined,
		getNextPageParam: (page) => page.nextCursor ?? undefined,
		enabled: known && !!name,
	})

	const results = books.data?.pages.flatMap((page) => page.items ?? []) ?? []
	const total = books.data?.pages[0]?.total
	const title = known ? nameFields[field].title(name) : name

	// A heading where the series changes (the server sends books series by series)
	const items: Item[] = []
	results.forEach((item, index) => {
		if (index === 0 || results[index - 1].groupId !== item.groupId) {
			items.push({ heading: item.group ?? '', seriesId: item.groupId, key: `h${item.groupId}-${index}` })
		}
		items.push({ book: item, key: `b${item.book!.id}` })
	})

	const save = async () => {
		try {
			const list = await smartListsCreate({ name: title.slice(0, 100), ...query! })
			router.push(href.list(`smart/${list.id}`))
		} catch (e) {
			showError('Couldn’t save the smart list', errorMessage(e))
		}
	}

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
							<Pressable onPress={item.seriesId ? () => router.push(href.series(item.seriesId!)) : undefined} className="pt-3" role="link">
								<Text size="lg" className="font-semibold">
									{item.heading}
								</Text>
							</Pressable>
						) : table ? (
							<BookRow book={item.book.book!} showSeries={false} />
						) : (
							<BookCard book={item.book.book!} />
						)
					}
					header={
						<View className="gap-3">
							<ScreenHeader
								title={title}
								subtitle={[known ? nameFields[field].label : undefined, total != null ? count(total, 'book') : undefined].filter(Boolean).join(' · ') || undefined}
								backTo={href.root}
								backLabel="Back"
								actions={
									known && (
										<PhoneActions filter={desktop ? undefined : filter}>
											<MenuItem icon={ListPlus} label="Save as smart list" onPress={save} />
											<SelectMenuItem selection={selection} allIds={results.map((item) => item.book!.id!)} />
										</PhoneActions>
									)
								}
							/>
							{books.isError && <Text className="text-fill-danger">{errorMessage(books.error)}</Text>}
							{desktop ? <BrowseToolbar filter={filter} /> : <ActiveFilters filter={filter} />}
						</View>
					}
					empty={<Text className="px-2 text-foreground-muted">{known ? 'No books found.' : 'This link isn’t valid.'}</Text>}
					isLoading={books.isLoading}
					hasNextPage={books.hasNextPage}
					isFetchingNextPage={books.isFetchingNextPage}
					fetchNextPage={books.fetchNextPage}
					refreshing={books.isRefetching && !books.isFetchingNextPage}
					onRefresh={() => books.refetch()}
				/>
			</SelectionProvider>
			{selection.bar}
		</View>
	)
}
