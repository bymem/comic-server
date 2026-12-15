import { useQueryClient } from '@tanstack/react-query'
import { router, useLocalSearchParams } from 'expo-router'
import { CircleCheck, ImageIcon, RotateCcw, Trash2 } from 'lucide-react-native'
import { useEffect, useState } from 'react'
import { Platform, View } from 'react-native'

import { errorMessage } from '~/api/fetcher'
import { BookSort, type SeriesDetailDto, SeriesKind, seriesMarkRead, seriesMarkUnread, useBooksListInfinite, useSeriesGet } from '~/api/generated'
import { ActiveFilters, useBrowseFilter } from '~/components/browse/BrowseFilter'
import { BrowseToolbar, PhoneActions, type SortField, useSort } from '~/components/browse/BrowseToolbar'
import { BookCard } from '~/components/browse/Cards'
import { CoverGrid } from '~/components/browse/CoverGrid'
import { SeriesCoverSheet } from '~/components/browse/CoverPicker'
import { BookRow } from '~/components/browse/Rows'
import { DetailActions, DetailLine, DetailTop, GenrePills, ReadPill, Summary } from '~/components/browse/DetailHero'
import { SelectMenuItem, SelectionProvider, useSelection } from '~/components/browse/Selection'
import { OptionsMenu } from '~/components/browse/SortMenu'
import { EditableTags } from '~/components/browse/Tags'
import { MenuItem } from '~/components/MenuButton'
import { PanelsMenuItems } from '~/components/PanelsStatus'
import { ScreenHeader } from '~/components/Screen'
import { Text } from '~/components/ui'
import { useMarkSeriesForDeletion } from '~/hooks/useMarkForDeletion'
import { confirm, showError } from '~/lib/confirm'
import { count } from '~/lib/format'
import { useBrowseHref } from '~/lib/useBrowseHref'
import { useDesktopLayout } from '~/lib/useDesktopLayout'
import { FolderView } from '~/screens/LibraryScreen'
import { useAuthStore } from '~/stores/auth'
import { useBrowseView } from '~/stores/browseView'

const bookSorts: SortField<BookSort>[] = [
	{ value: BookSort.Number, label: 'Number' },
	{ value: BookSort.Title, label: 'Title' },
	{ value: BookSort.Added, label: 'Date added', descending: true },
]

/** A series: its cover behind the page (clear at the top), title, "Continue", details, then its books in reading order. */
export default function SeriesScreen() {
	const { id } = useLocalSearchParams<{ id: string }>()
	const series = useSeriesGet(id)
	const { sort, setSort } = useSort(bookSorts, BookSort.Number)
	const filter = useBrowseFilter()
	const layout = useBrowseView((state) => state.layout)
	// Only a plain series lists its books here (a Parent shows as a library, a one-shot opens its book)
	const plain = series.data?.kind === SeriesKind.Series
	const books = useBooksListInfinite(
		{ seriesId: id, sort: sort.by, descending: sort.descending, limit: 60, ...filter.params },
		{ query: { enabled: plain, initialPageParam: undefined, getNextPageParam: (page) => page.nextCursor ?? undefined } },
	)
	const items = books.data?.pages.flatMap((page) => page.items ?? []) ?? []
	const data = series.data
	const href = useBrowseHref()
	const selection = useSelection()
	const next = data?.continue
	const desktop = useDesktopLayout()
	const isAdmin = useAuthStore((state) => state.user?.isAdmin)
	const table = desktop && layout === 'table'
	const [choosingCover, setChoosingCover] = useState(false)
	const markSeriesForDeletion = useMarkSeriesForDeletion()

	// A one-shot's page is its book's (a link to the series of a loose book lands there)
	useEffect(() => {
		if (data?.kind === SeriesKind.OneShot && data.bookId) {
			router.replace(href.book(data.bookId))
		}
	}, [data?.kind, data?.bookId, href])

	// A folder of series (Batman's arcs): shown like a library
	if (data?.kind === SeriesKind.Parent) {
		return <FolderView libraryId={data.libraryId!} parent={data} />
	}

	return (
		<View className="flex-1">
			<SelectionProvider value={selection.value}>
				<CoverGrid
					cover={data?.cover?.url}
					items={items}
					keyOf={(book) => book.id!}
					table={table}
					renderItem={(book) => (table ? <BookRow book={book} /> : <BookCard book={book} />)}
					header={
						<View className="gap-5 pb-2">
							{/* Desktop: the toolbar (search, cover size, filters, sort, grid/table) at the top, like the library pages; kept while nothing matches */}
							{desktop && !!data?.bookCount && <BrowseToolbar fields={bookSorts} sort={sort} onSort={setSort} filter={filter} />}
							{/* TV: straight to the books, quick to get through with the remote: just the series' name; filter and options sit in the top bar */}
							{Platform.isTV && (
								<ScreenHeader
									title={data?.name ?? ''}
									actions={
										data && (
											<PhoneActions fields={bookSorts} sort={sort} onSort={setSort} filter={data.bookCount ? filter : undefined}>
												<MarkAllReadItem series={data} />
											</PhoneActions>
										)
									}
								/>
							)}
							{!Platform.isTV && <DetailTop
								title={data?.name ?? ''}
								// Desktop: the cover as a card beside the title (phones only show it blurred behind the page)
								card={desktop && data ? { thumbnail: data.cover } : undefined}
								more={
									data && (
										<>
											<DetailActions
												target="series"
												id={data.id!}
												favorite={data.favorite}
												wantToRead={data.wantToRead}
												pill={
													next && (
														<ReadPill
															// Books without a number would put their whole title here: just "Read" / "Continue" then
															label={`${next.started ? 'Continue' : 'Read'}${next.number ? ` #${next.number}` : ''}`}
															ariaLabel={`${next.started ? 'Continue' : 'Read'} ${next.number ? `#${next.number}` : next.title}`}
															onPress={() => router.push(`/read/${next.bookId}`)}
														/>
													)
												}
											/>
											<Summary text={data.summary} />
											<EditableTags target="series" id={data.id!} tags={data.tags ?? []} />
										</>
									)
								}
								header={
									<ScreenHeader
										title=""
										compactTitle={data?.name ?? ''}
										// In a Parent folder: back to it. Desktop: else the series' library (the sidebar has no Library page)
										backTo={data?.parentId ? href.series(data.parentId) : desktop && data ? `/library/${data.libraryId}` : href.root}
										backLabel={
											data?.parentId
												? (data.parentName ?? undefined)
												: desktop && data
													? (data.libraryName ?? 'Library')
													: href.root === '/lists'
														? 'Lists'
														: href.root === '/'
															? 'Home'
															: 'Library'
										}
										actions={
											data &&
											(desktop ? (
												<OptionsMenu>
													<SelectMenuItem selection={selection} allIds={items.map((book) => book.id!)} />
													<MarkAllReadItem series={data} />
													{isAdmin && <MenuItem icon={ImageIcon} label="Choose cover" onPress={() => setChoosingCover(true)} />}
													{isAdmin && (
														<MenuItem
															icon={Trash2}
															label="Mark for deletion"
															destructive
															// Gone for everyone: back to the folder or library it was in
															onPress={() => markSeriesForDeletion(data).then((marked) => marked && router.replace(data.parentId ? href.series(data.parentId) : href.root))}
														/>
													)}
													{isAdmin && <PanelsMenuItems SeriesId={data.id!} />}
												</OptionsMenu>
											) : (
												// Phones: the filter button, and the sort above the series' actions
												<PhoneActions fields={bookSorts} sort={sort} onSort={setSort} filter={data.bookCount ? filter : undefined}>
													<SelectMenuItem selection={selection} allIds={items.map((book) => book.id!)} />
													<MarkAllReadItem series={data} />
													{isAdmin && <MenuItem icon={ImageIcon} label="Choose cover" onPress={() => setChoosingCover(true)} />}
													{isAdmin && (
														<MenuItem
															icon={Trash2}
															label="Mark for deletion"
															destructive
															// Gone for everyone: back to the folder or library it was in
															onPress={() => markSeriesForDeletion(data).then((marked) => marked && router.replace(data.parentId ? href.series(data.parentId) : href.root))}
														/>
													)}
													{isAdmin && <PanelsMenuItems SeriesId={data.id!} />}
												</PhoneActions>
											))
										}
									/>
								}
							>
								{data && (
									<>
										<DetailLine>
											{[data.libraryName, count(data.bookCount, 'book'), data.finishedCount ? `${data.finishedCount} read` : undefined].filter(Boolean).join(' · ')}
										</DetailLine>
										<GenrePills genres={data.genres} />
									</>
								)}
							</DetailTop>}
							{series.isError && <Text className="text-fill-danger">This series isn't available.</Text>}
							{!desktop && !Platform.isTV && (items.length > 0 || filter.count > 0) && <Text className="text-2xl font-extrabold">Books</Text>}
							{!desktop && <ActiveFilters filter={filter} />}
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
			{choosingCover && data && <SeriesCoverSheet seriesId={data.id!} coverBookId={data.coverBookId} onClose={() => setChoosingCover(false)} />}
		</View>
	)
}

/** For the Options menu: Mark all read, or Mark all unread once everything is read. */
function MarkAllReadItem({ series }: { series: SeriesDetailDto }) {
	const queryClient = useQueryClient()
	const allRead = !!series.bookCount && series.finishedCount === series.bookCount

	const mark = async (read: boolean) => {
		if (!read && !(await confirm('Mark all unread?', `Your progress in all ${series.bookCount} books of ${series.name} is removed. Reading stats stay.`, 'Mark unread'))) {
			return
		}
		try {
			await (read ? seriesMarkRead(series.id!) : seriesMarkUnread(series.id!))
			// Progress shows on Home, lists and this page
			queryClient.invalidateQueries()
		} catch (e) {
			showError("Couldn't change it", errorMessage(e))
		}
	}

	return <MenuItem icon={allRead ? RotateCcw : CircleCheck} label={allRead ? 'Mark all unread' : 'Mark all read'} onPress={() => mark(!allRead)} />
}
