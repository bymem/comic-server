import { useQueryClient } from '@tanstack/react-query'
import { router, useLocalSearchParams } from 'expo-router'
import { BookCheck, BookX, ListPlus, Trash2 } from 'lucide-react-native'
import { useState } from 'react'
import { Pressable, View } from 'react-native'

import { errorMessage } from '~/api/fetcher'
import { type BookDetailDto, BookKind, collectionsBatch, useBooksGet } from '~/api/generated'
import { readingPercentage } from '~/components/browse/Cover'
import { DetailActions, DetailHero, DetailLine, GenrePills, ReadPill, Summary } from '~/components/browse/DetailHero'
import { ReadingListPicker } from '~/components/browse/ReadingListPicker'
import { EditableTags } from '~/components/browse/Tags'
import { MenuItem } from '~/components/MenuButton'
import { Screen } from '~/components/Screen'
import { Text } from '~/components/ui'
import { useMarkForDeletion } from '~/hooks/useMarkForDeletion'
import { showError } from '~/lib/confirm'
import { useBrowseHref } from '~/lib/useBrowseHref'
import { cn } from '~/lib/utils'
import { useAuthStore } from '~/stores/auth'

const kindLabels: Record<BookKind, string> = {
	Cbz: 'CBZ',
	Cbr: 'CBR',
	Epub: 'EPUB',
	Pdf: 'PDF',
	ImageFolder: 'Image folder',
}

/** A book: its cover behind the page, the cover card with the read pill, then everything the file told us about it. */
export default function BookScreen() {
	const { id } = useLocalSearchParams<{ id: string }>()
	const book = useBooksGet(id)
	const href = useBrowseHref()
	const isAdmin = useAuthStore((state) => state.user?.isAdmin)
	const markForDeletion = useMarkForDeletion()
	const queryClient = useQueryClient()
	const [picking, setPicking] = useState(false)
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
			backTo={data ? href.series(data.seriesId!) : href.root}
			cover={data?.thumbnail?.url}
			onRefresh={book.refetch}
			refreshing={book.isRefetching}
			actions={
				data && (
					<DetailActions target="book" id={data.id!} favorite={data.favorite} wantToRead={data.wantToRead}>
						<MenuItem icon={ListPlus} label="Add to reading list" onPress={() => setPicking(true)} />
						<MenuItem icon={finished ? BookX : BookCheck} label={finished ? 'Mark as unread' : 'Mark as read'} onPress={markRead} />
						{isAdmin && (
							<MenuItem
								icon={Trash2}
								label="Mark for deletion"
								destructive
								onPress={() => markForDeletion([data.id!]).then((marked) => marked && router.replace(href.series(data.seriesId!)))}
							/>
						)}
					</DetailActions>
				)
			}
		>
			{book.isError && <Text className="text-fill-danger">This book isn't available.</Text>}
			{data && (
				<>
					<DetailHero thumbnail={data.thumbnail} title={data.title ?? ''} progress={readingPercentage(data.progress)} pill={<BookReadPill book={data} />}>
						<Pressable onPress={() => router.push(href.series(data.seriesId!))} role="link">
							<DetailLine>{[data.seriesName + (data.number ? ` #${data.number}` : ''), ...subtitle(data)].join(' · ')}</DetailLine>
						</Pressable>
						{creators(data) && <DetailLine>By {creators(data)}</DetailLine>}
						<GenrePills genres={data.genres} />
					</DetailHero>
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
					{picking && <ReadingListPicker bookIds={[data.id!]} onClose={() => setPicking(false)} />}
				</>
			)}
		</Screen>
	)
}

/** Read / Continue · Page 12 of 40 (e-books: 45% read) / Read again. */
function BookReadPill({ book }: { book: BookDetailDto }) {
	const isEpub = book.kind === 'Epub'
	const progress = book.progress
	const reading = progress && !progress.finished
	const label = reading ? 'Continue' : progress?.finished ? 'Read again' : 'Read'
	const detail = reading ? (isEpub ? `${Math.round(progress.percentage ?? 0)}% read` : `Page ${progress.page} of ${book.pageCount}`) : progress?.finished || isEpub ? undefined : `${book.pageCount} pages`
	return <ReadPill label={label} detail={detail} onPress={() => router.push(`/read/${book.id}`)} />
}

/** "Alan Moore, Brian Bolland": writers, then artists, at most three. */
function creators(book: BookDetailDto): string {
	const names = [...new Set([...(book.writers ?? []), ...(book.pencillers ?? [])])]
	return names.slice(0, 3).join(', ')
}

/** People and publishing details; rows only for what the file actually had. */
function Credits({ book }: { book: BookDetailDto }) {
	const people: [string, string[] | null | undefined][] = [
		['Writer', book.writers],
		['Pencils', book.pencillers],
		['Inks', book.inkers],
		['Colors', book.colorists],
		['Letters', book.letterers],
		['Cover', book.coverArtists],
		['Editor', book.editors],
		['Characters', book.characters],
		['Teams', book.teams],
	]
	const rows = [
		...people.filter(([, names]) => names?.length).map(([label, names]) => ({ label, value: names!.join(', ') })),
		...(book.publisher ? [{ label: 'Publisher', value: [book.publisher, book.imprint].filter(Boolean).join(' / ') }] : []),
		...(book.language ? [{ label: 'Language', value: book.language }] : []),
		...(book.ageRating ? [{ label: 'Age rating', value: book.ageRating }] : []),
		...(book.isbn ? [{ label: 'ISBN', value: book.isbn }] : []),
	]
	if (rows.length === 0) {
		return null
	}

	return <DetailGrid title="Details" rows={rows} />
}

type DetailRow = { label: string; value: string; /** Takes the full width (long values like the file name). */ wide?: boolean }

/** Label/value lines under a big heading, with thin dividers (the plain list style): two columns on wider screens. */
function DetailGrid({ title, rows }: { title: string; rows: DetailRow[] }) {
	return (
		<View className="gap-2">
			<Text className="text-2xl font-extrabold">{title}</Text>
			<View className="flex-row flex-wrap">
				{rows.map((row) => (
					<View key={row.label} className={cn('w-full gap-0.5 border-t border-edge py-3', !row.wide && 'tablet:w-1/2 tablet:pr-4')}>
						<Text size="sm" className="text-foreground-muted">
							{row.label}
						</Text>
						<Text selectable>{row.value}</Text>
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
