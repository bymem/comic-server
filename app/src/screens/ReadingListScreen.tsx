import { router, useLocalSearchParams } from 'expo-router'
import { BookOpen, X } from 'lucide-react-native'
import { useEffect, useState } from 'react'
import { Pressable, View } from 'react-native'

import {
	type BookDto,
	readingListsDelete,
	readingListsRemoveBook,
	readingListsRename,
	readingListsReorder,
	useReadingListsGet,
} from '~/api/generated'
import { Cover, readingPercentage } from '~/components/browse/Cover'
import { useRefreshReadingLists } from '~/components/browse/ReadingListPicker'
import { ReorderList } from '~/components/ReorderList'
import { Screen } from '~/components/Screen'
import { Button, Icon, RawInput, Text } from '~/components/ui'
import { confirm } from '~/lib/confirm'
import { useBrowseHref } from '~/lib/useBrowseHref'
import { cn } from '~/lib/utils'

const rowHeight = 76

/** A reading list (spec 6.5): its books in order and "Continue". Edit mode: drag to reorder, remove, rename, delete. */
export default function ReadingListScreen() {
	const { id } = useLocalSearchParams<{ id: string }>()
	const list = useReadingListsGet(id)
	const refresh = useRefreshReadingLists()
	const href = useBrowseHref()
	const [editing, setEditing] = useState(false)
	const [name, setName] = useState('')
	// Shown order: follows the server, but changes at once when a book is dragged or removed
	const [books, setBooks] = useState<BookDto[]>([])
	useEffect(() => setBooks(list.data?.books ?? []), [list.data])
	useEffect(() => setName(list.data?.name ?? ''), [list.data?.name])

	const data = list.data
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
		<Screen
			title={editing ? '' : (data?.name ?? '')}
			backTo={href.lists}
			backLabel="Lists"
			onRefresh={list.refetch}
			refreshing={list.isRefetching}
			actions={
				data && (
					<Button variant="ghost" size="sm" onPress={editing ? finishEditing : () => setEditing(true)}>
						<Text className="text-foreground-brand">{editing ? 'Done' : 'Edit'}</Text>
					</Button>
				)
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

			{data && !editing && books.length > 0 && (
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
				<Text className="text-foreground-muted">No books in this list yet. Use "Add to list" on a book's page.</Text>
			)}

			{books.length > 0 && (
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
						books.map((book, index) => (
							<Pressable
								key={book.id}
								onPress={() => router.push(href.book(book.id!))}
								className={cn('flex-row items-center px-4 active:opacity-80', index > 0 && 'border-t border-edge')}
								style={{ height: rowHeight }}
								role="link"
							>
								<BookRow book={book} />
							</Pressable>
						))
					)}
				</View>
			)}
		</Screen>
	)
}

/** Small cover, title, series and how far the user is. */
function BookRow({ book }: { book: BookDto }) {
	const progress = book.progress
	const status = progress?.finished ? 'Read' : progress ? `${Math.round(readingPercentage(progress) ?? 0)}%` : undefined

	return (
		<View className="flex-1 flex-row items-center gap-3">
			<View className="w-10">
				<Cover thumbnail={book.thumbnail} title={book.title ?? ''} small />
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
