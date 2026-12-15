import { router, useLocalSearchParams } from 'expo-router'
import { BookOpen, Check, Pencil, X } from 'lucide-react-native'
import { useEffect, useState } from 'react'
import { View } from 'react-native'

import {
	type BookDto,
	readingListsDelete,
	readingListsRemoveBook,
	readingListsRename,
	readingListsReorder,
	useReadingListsGet,
} from '~/api/generated'
import { ActiveFilters, useBrowseFilter } from '~/components/browse/BrowseFilter'
import { BrowseToolbar, PhoneActions } from '~/components/browse/BrowseToolbar'
import { BookCard } from '~/components/browse/Cards'
import { Cover, readingPercentage } from '~/components/browse/Cover'
import { useRefreshReadingLists } from '~/components/browse/ReadingListPicker'
import { SelectMenuItem, SelectionProvider, useSelection } from '~/components/browse/Selection'
import { MenuItem } from '~/components/MenuButton'
import { ReorderList } from '~/components/ReorderList'
import { Screen } from '~/components/Screen'
import { Button, Icon, RawInput, Text } from '~/components/ui'
import { confirm } from '~/lib/confirm'
import { count } from '~/lib/format'
import { useBrowseHref } from '~/lib/useBrowseHref'
import { useDesktopLayout } from '~/lib/useDesktopLayout'
import { useGrid } from '~/lib/useGrid'
import { cn } from '~/lib/utils'
import { useBrowseView } from '~/stores/browseView'
import { Pressable } from '~/components/ui/pressable'

const rowHeight = 76

/** A reading list (spec 6.5): its books in order and "Continue". Edit mode: drag to reorder, remove, rename, delete. */
export default function ReadingListScreen() {
	const { id } = useLocalSearchParams<{ id: string }>()
	const desktop = useDesktopLayout()
	const layout = useBrowseView((state) => state.layout)
	const grid = useGrid()
	// Desktop: the toolbar's search and filters keep the matching books, in the list's order
	const filter = useBrowseFilter()
	const filtered = filter.count > 0 || !!filter.params.search
	const list = useReadingListsGet(id, filter.params)
	const refresh = useRefreshReadingLists()
	const href = useBrowseHref()
	const [editing, setEditing] = useState(false)
	const [name, setName] = useState('')
	// Shown order: follows the server, but changes at once when a book is dragged or removed
	const [books, setBooks] = useState<BookDto[]>([])
	useEffect(() => setBooks(list.data?.books ?? []), [list.data])
	useEffect(() => setName(list.data?.name ?? ''), [list.data?.name])

	const data = list.data
	const selection = useSelection()
	const finished = books.filter((book) => book.progress?.finished).length
	const next = books.find((book) => book.id === data?.continueBookId)

	const reorder = async (ordered: BookDto[]) => {
		setBooks(ordered)
		await readingListsReorder(id, { bookIds: ordered.map((book) => book.id!) })
		refresh()
	}

	const remove = async (book: BookDto) => {
		setBooks((current) => current.filter((item) => item.id !== book.id))
		await readingListsRemoveBook(id, book.id!)
		refresh()
	}

	const finishEditing = async () => {
		const clean = name.trim()
		if (clean && clean !== data?.name) {
			await readingListsRename(id, { name: clean })
			refresh()
		}
		setEditing(false)
	}

	const deleteList = async () => {
		if (await confirm('Delete this reading list?', `"${data?.name}" is deleted. The books stay in the library.`, 'Delete')) {
			await readingListsDelete(id)
			await refresh()
			router.dismissTo(href.lists)
		}
	}

	return (
		<View className="flex-1">
			<Screen
				title={editing ? '' : (data?.name ?? '')}
				subtitle={data && !editing ? `${count(books.length, 'book')}${finished > 0 ? ` · ${finished} read` : ''}` : undefined}
				backTo={href.lists}
				backLabel="Lists"
				// Desktop: covers use the width, like the other grid pages
				wide={desktop}
				onRefresh={list.refetch}
				refreshing={list.isRefetching}
				actions={
					data &&
					(editing ? (
						<Button variant="ghost" size="sm" onPress={finishEditing}>
							<Text className="text-foreground-brand">Done</Text>
						</Button>
					) : (
						// Phones: with the filter button beside it (desktop: the toolbar). The list's own order stays
						<PhoneActions filter={desktop ? undefined : filter}>
							{/* Reordering needs the whole list: not while searching or filtering */}
							{!selection.selecting && !filtered && <MenuItem icon={Pencil} label="Edit list" onPress={() => setEditing(true)} />}
							<SelectMenuItem selection={selection} allIds={books.map((book) => book.id!)} />
						</PhoneActions>
					))
				}
			>
				{list.isError && <Text className="text-fill-danger">This reading list isn't available.</Text>}

				{data && editing && (
					<View className="gap-3">
						<RawInput value={name} onChangeText={setName} aria-label="List name" onSubmitEditing={finishEditing} />
						<Button variant="destructive" onPress={deleteList} className="self-start">
							<Text className="text-fill-danger">Delete list</Text>
						</Button>
					</View>
				)}

				{!editing && data && (desktop ? <BrowseToolbar filter={filter} /> : <ActiveFilters filter={filter} />)}

				{data && !editing && !filtered && books.length > 0 && (
					<View className="flex-row flex-wrap items-center gap-3">
						{next ? (
							<Button variant="brand" onPress={() => router.push(`/read/${next.id}`)} className="flex-row gap-2">
								<Icon as={BookOpen} size={18} className="text-foreground-on-fill" />
								<Text>{next.progress ? 'Continue' : 'Start'}</Text>
							</Button>
						) : (
							<Text className="text-foreground-muted">You've read every book in this list.</Text>
						)}
						{next && (
							<Text className="shrink text-foreground-muted" numberOfLines={1}>
								{next.title}
							</Text>
						)}
					</View>
				)}

				{data && books.length === 0 && (
					<Text className="text-foreground-muted">{filtered ? 'Nothing matches.' : 'No books in this list yet. Use "Add to list" on a book\'s page.'}</Text>
				)}

				{/* Desktop grid view: the covers in the list's order */}
				{desktop && layout === 'grid' && !editing && books.length > 0 && (
					<SelectionProvider value={selection.value}>
						<View className="flex-row flex-wrap" style={{ gap: grid.gap }}>
							{books.map((book) => (
								<BookCard key={book.id} book={book} width={grid.coverWidth} subtitle={book.seriesName} />
							))}
						</View>
					</SelectionProvider>
				)}

				{books.length > 0 && !(desktop && layout === 'grid' && !editing) && (
					<View className="squircle overflow-hidden rounded-2xl bg-background-surface">
						{editing ? (
							<ReorderList
								key={books.map((book) => book.id).join()}
								items={books}
								keyOf={(book) => book.id!}
								rowHeight={rowHeight}
								onReorder={reorder}
								renderRow={(book) => (
									<View className="flex-row items-center" style={{ height: rowHeight }}>
										<Pressable onPress={() => remove(book)} className="h-full w-12 items-center justify-center" aria-label={`Remove ${book.title}`}>
											<Icon as={X} size={20} className="text-fill-danger" />
										</Pressable>
										<BookRow book={book} />
									</View>
								)}
							/>
						) : (
							books.map((book, index) => {
								// Select mode: a tap picks the book, with the cards' tick circle on the right
								const selected = selection.selecting ? selection.value.selected.has(book.id!) : undefined
								return (
									<Pressable
										key={book.id}
										onPress={() => (selected === undefined ? router.push(href.book(book.id!)) : selection.value.toggle(book.id!))}
										className={cn('flex-row items-center gap-3 px-4 active:opacity-80', index > 0 && 'border-t border-edge')}
										style={{ height: rowHeight }}
										role={selected === undefined ? 'link' : 'checkbox'}
										aria-checked={selected}
									>
										<BookRow book={book} />
										{selected !== undefined && (
											<View className={cn('h-7 w-7 items-center justify-center rounded-full border-2', selected ? 'border-fill-brand bg-fill-brand' : 'border-edge')}>
												{selected && <Icon as={Check} size={16} className="text-white" />}
											</View>
										)}
									</Pressable>
								)
							})
						)}
					</View>
				)}
			</Screen>
			{selection.bar}
		</View>
	)
}

/** Small cover, title, series and how far the user is. */
function BookRow({ book }: { book: BookDto }) {
	const progress = book.progress
	const status = progress?.finished ? 'Read' : progress ? `${Math.round(readingPercentage(progress) ?? 0)}%` : undefined

	return (
		<View className="flex-1 flex-row items-center gap-3">
			<View className="w-10">
				<Cover thumbnail={book.thumbnail} title={book.title ?? ''} />
			</View>
			<View className="flex-1">
				<Text className="font-medium" numberOfLines={1}>
					{book.title}
				</Text>
				<Text size="sm" className="text-foreground-muted" numberOfLines={1}>
					{[book.seriesName, status].filter(Boolean).join(' · ')}
				</Text>
			</View>
		</View>
	)
}
