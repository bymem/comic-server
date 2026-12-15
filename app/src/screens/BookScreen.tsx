import { useQueryClient } from '@tanstack/react-query'
import { type Href, router, useLocalSearchParams } from 'expo-router'
import { BookCheck, BookX, ImageIcon, ListPlus, Trash2 } from 'lucide-react-native'
import { type ReactNode, useState } from 'react'
import { View } from 'react-native'

import { errorMessage } from '~/api/fetcher'
import { type BookDetailDto, BookKind, BookSort, collectionsBatch, SmartListField, useBooksGet, useBooksList } from '~/api/generated'
import { BookCard } from '~/components/browse/Cards'
import { readingPercentage } from '~/components/browse/Cover'
import { CoverRow } from '~/components/browse/CoverRow'
import { NameLinks } from '~/components/browse/NameLinks'
import { DetailActions, DetailLine, DetailTop, GenrePills, ReadPill, Summary } from '~/components/browse/DetailHero'
import { OptionsMenu } from '~/components/browse/SortMenu'
import { BookCoverSheet } from '~/components/browse/CoverPicker'
import { ReadingListPicker } from '~/components/browse/ReadingListPicker'
import { EditableTags } from '~/components/browse/Tags'
import { MenuItem } from '~/components/MenuButton'
import { PanelsMenuItems } from '~/components/PanelsStatus'
import { Screen } from '~/components/Screen'
import { Text } from '~/components/ui'
import { useMarkForDeletion } from '~/hooks/useMarkForDeletion'
import type { NameField } from '~/lib/nameFields'
import { showError } from '~/lib/confirm'
import { useBrowseHref } from '~/lib/useBrowseHref'
import { useDesktopLayout } from '~/lib/useDesktopLayout'
import { cn } from '~/lib/utils'
import { useAuthStore } from '~/stores/auth'
import { Pressable } from '~/components/ui/pressable'

const kindLabels: Record<BookKind, string> = {
	Cbz: 'CBZ',
	Cbr: 'CBR',
	Epub: 'EPUB',
	Pdf: 'PDF',
	ImageFolder: 'Image folder',
}

/** A book: its cover behind the page (clear at the top), title, the read pill, then everything the file told us about it. */
export default function BookScreen() {
	const { id } = useLocalSearchParams<{ id: string }>()
	const book = useBooksGet(id)
	const href = useBrowseHref()
	const isAdmin = useAuthStore((state) => state.user?.isAdmin)
	const markForDeletion = useMarkForDeletion()
	const queryClient = useQueryClient()
	const [picking, setPicking] = useState(false)
	const [choosingCover, setChoosingCover] = useState(false)
	const desktop = useDesktopLayout()
	// Up from a book: its series; a one-shot's (a loose book): the folder it's in, or its library
	const up = (book: BookDetailDto): Href =>
		!book.oneShot ? href.series(book.seriesId!) : book.parentSeriesId ? href.series(book.parentSeriesId) : desktop ? (`/library/${book.libraryId}` as Href) : href.root
	const upLabel = (book: BookDetailDto) => (!book.oneShot ? (book.seriesName ?? undefined) : (book.parentSeriesName ?? book.libraryName ?? undefined))
	const data = book.data
	const finished = !!data?.progress?.finished

	const markRead = async () => {
		try {
			await collectionsBatch({ bookIds: [id], action: finished ? 'MarkUnread' : 'MarkRead' })
			// Progress shows on Home, lists and this page
			queryClient.invalidateQueries()
		} catch (e) {
			showError("Couldn't change it", errorMessage(e))
		}
	}

	return (
		<Screen
			title=""
			compactTitle={data?.title ?? ''}
			backTo={data ? up(data) : href.root}
			backLabel={data ? upLabel(data) : undefined}
			cover={data?.thumbnail?.url}
			dimCover
			// Desktop: cover and details side by side, using the width
			wide={desktop}
			onRefresh={book.refetch}
			refreshing={book.isRefetching}
			actions={
				data && (
					<OptionsMenu>
						<MenuItem icon={ListPlus} label="Add to reading list" onPress={() => setPicking(true)} />
						<MenuItem icon={finished ? BookX : BookCheck} label={finished ? 'Mark as unread' : 'Mark as read'} onPress={markRead} />
						{isAdmin && (
							<MenuItem
								icon={Trash2}
								label="Mark for deletion"
								destructive
								onPress={() => markForDeletion([data.id!]).then((marked) => marked && router.replace(up(data)))}
							/>
						)}
						{isAdmin && data.kind !== BookKind.Epub && <MenuItem icon={ImageIcon} label="Choose cover" onPress={() => setChoosingCover(true)} />}
						{isAdmin && data.kind !== BookKind.Epub && <PanelsMenuItems BookId={data.id!} />}
					</OptionsMenu>
				)
			}
		>
			{book.isError && <Text className="text-fill-danger">This book isn't available.</Text>}
			{data && (
				<>
					<DetailTop
						title={data.title ?? ''}
						card={{ thumbnail: data.thumbnail, progress: readingPercentage(data.progress) }}
						more={
							<>
								<Summary text={data.summary} />
								<EditableTags target="book" id={data.id!} tags={data.tags ?? []} />
								<Credits book={data} />
								<DetailGrid
									title="File"
									rows={[
										{ label: 'Format', value: data.kind ? kindLabels[data.kind] : '—' },
										...(data.pageCount ? [{ label: 'Pages', value: String(data.pageCount) }] : []),
										{ label: 'Size', value: fileSize(data.sizeBytes) },
										{ label: 'Added', value: data.createdAt ? new Date(data.createdAt).toLocaleDateString() : '—' },
										{ label: 'File', value: data.fileName ?? '', wide: true },
									]}
								/>
							</>
						}
						belowCard={
							<View className={cn('gap-2', desktop ? 'items-start' : 'items-center')}>
								<DetailActions target="book" id={data.id!} favorite={data.favorite} wantToRead={data.wantToRead} pill={<ReadPill label={readLabel(data)} onPress={() => router.push(`/read/${data.id}`)} />} />
								{!!progressText(data) && <Text className="text-foreground-muted">{progressText(data)}</Text>}
							</View>
						}
					>
						{data.oneShot ? (
							// A one-shot has no series of its own to link to
							subtitle(data).length > 0 && <DetailLine>{subtitle(data).join(' · ')}</DetailLine>
						) : (
							<Pressable onPress={() => router.push(href.series(data.seriesId!))} role="link">
								<DetailLine>{[data.seriesName + (data.number ? ` #${data.number}` : ''), ...subtitle(data)].join(' · ')}</DetailLine>
							</Pressable>
						)}
						{!!creators(data) && <DetailLine>By {creators(data)}</DetailLine>}
						<GenrePills genres={data.genres} />
					</DetailTop>
					{desktop && !data.oneShot && <SeriesBooksRow book={data} />}
					{picking && <ReadingListPicker bookIds={[data.id!]} onClose={() => setPicking(false)} />}
					{choosingCover && <BookCoverSheet bookId={data.id!} coverPage={data.coverPage} onClose={() => setChoosingCover(false)} />}
				</>
			)}
		</Screen>
	)
}

/** Desktop (Stump-like): the other books in this book's series, as a row under the details. */
function SeriesBooksRow({ book }: { book: BookDetailDto }) {
	const href = useBrowseHref()
	const books = useBooksList({ seriesId: book.seriesId!, sort: BookSort.Number, limit: 60 })
	const others = books.data?.items?.filter((item) => item.id !== book.id) ?? []
	return (
		<CoverRow
			title={`More in ${book.seriesName}`}
			onTitlePress={() => router.push(href.series(book.seriesId!))}
			items={others}
			keyOf={(item) => item.id!}
			renderItem={(item, width) => <BookCard book={item} width={width} />}
		/>
	)
}

function readLabel(book: BookDetailDto): string {
	const progress = book.progress
	return progress && !progress.finished ? 'Continue' : progress?.finished ? 'Read again' : 'Read'
}

/** Under the read pill: "Page 12 of 40" (e-books: "45% read"), "Finished" or "40 pages". */
function progressText(book: BookDetailDto): string | undefined {
	const progress = book.progress
	const isEpub = book.kind === 'Epub'
	if (progress && !progress.finished) {
		return isEpub ? `${Math.round(progress.percentage ?? 0)}% read` : `Page ${progress.page} of ${book.pageCount}`
	}
	if (progress?.finished) {
		return 'Finished'
	}
	return isEpub ? undefined : `${book.pageCount} pages`
}

/** "Alan Moore, Brian Bolland": writers, then artists, at most three. */
function creators(book: BookDetailDto): string {
	const names = [...new Set([...(book.writers ?? []), ...(book.pencillers ?? [])])]
	return names.slice(0, 3).join(', ')
}

/** People and publishing details; rows only for what the file actually had. */
function Credits({ book }: { book: BookDetailDto }) {
	// Each name opens the books with it
	const people: [string, NameField, string[] | null | undefined][] = [
		['Writer', SmartListField.Writers, book.writers],
		['Pencils', SmartListField.Pencillers, book.pencillers],
		['Inks', SmartListField.Inkers, book.inkers],
		['Colors', SmartListField.Colorists, book.colorists],
		['Letters', SmartListField.Letterers, book.letterers],
		['Cover', SmartListField.CoverArtists, book.coverArtists],
		['Editor', SmartListField.Editors, book.editors],
		['Characters', SmartListField.Characters, book.characters],
		['Teams', SmartListField.Teams, book.teams],
	]
	const rows: DetailRow[] = [
		...people.filter(([, , names]) => names?.length).map(([label, field, names]) => ({ label, value: <NameLinks field={field} names={names!} /> })),
		...(book.publisher
			? [
					{
						label: 'Publisher',
						value: (
							<Text>
								<NameLinks field={SmartListField.Publisher} names={[book.publisher]} />
								{book.imprint ? ` / ${book.imprint}` : ''}
							</Text>
						),
					},
				]
			: []),
		...(book.language ? [{ label: 'Language', value: book.language }] : []),
		...(book.ageRating ? [{ label: 'Age rating', value: book.ageRating }] : []),
		...(book.isbn ? [{ label: 'ISBN', value: book.isbn }] : []),
	]
	if (rows.length === 0) {
		return null
	}

	return <DetailGrid title="Details" rows={rows} />
}

type DetailRow = { label: string; value: ReactNode; /** Takes the full width (long values like the file name). */ wide?: boolean }

/** Label/value lines under a big heading, with thin dividers (the plain list style): two columns on wider screens. */
function DetailGrid({ title, rows }: { title: string; rows: DetailRow[] }) {
	return (
		<View className="gap-2">
			<Text className="text-2xl font-extrabold desktop:text-base">{title}</Text>
			<View className="flex-row flex-wrap">
				{rows.map((row) => (
					<View key={row.label} className={cn('w-full gap-0.5 border-t border-edge py-3 desktop:py-2', !row.wide && 'tablet:w-1/2 tablet:pr-4')}>
						<Text size="sm" className="text-foreground-muted">
							{row.label}
						</Text>
						{typeof row.value === 'string' ? <Text selectable>{row.value}</Text> : row.value}
					</View>
				))}
			</View>
		</View>
	)
}

/** ["Vol. 2", "March 1987"]: the volume and date (the number goes with the series name). */
function subtitle(book: BookDetailDto): string[] {
	const parts: string[] = []
	if (book.volume) {
		parts.push(`Vol. ${book.volume}`)
	}
	if (book.year) {
		parts.push(
			book.month ? new Date(book.year, book.month - 1).toLocaleDateString(undefined, { month: 'long', year: 'numeric' }) : String(book.year),
		)
	}
	return parts
}

function fileSize(bytes?: number): string {
	if (!bytes) {
		return '—'
	}
	const units = ['B', 'KB', 'MB', 'GB']
	let value = bytes
	let unit = 0
	while (value >= 1024 && unit < units.length - 1) {
		value /= 1024
		unit++
	}
	return `${value.toFixed(unit > 1 ? 1 : 0)} ${units[unit]}`
}
