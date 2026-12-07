import { router, useLocalSearchParams } from 'expo-router'
import { BookOpen, Trash2 } from 'lucide-react-native'
import { Pressable, View } from 'react-native'

import { type BookDetailDto, BookKind, useBooksGet } from '~/api/generated'
import { Cover, readingPercentage } from '~/components/browse/Cover'
import { MarkButtons } from '~/components/browse/MarkButtons'
import { EditableTags } from '~/components/browse/Tags'
import { ListGroup, ListRow } from '~/components/List'
import { Screen } from '~/components/Screen'
import { Button, Icon, Text } from '~/components/ui'
import { useMarkForDeletion } from '~/hooks/useMarkForDeletion'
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

/** A book: cover, title, series, and everything the file told us about it. */
export default function BookScreen() {
	const { id } = useLocalSearchParams<{ id: string }>()
	const book = useBooksGet(id)
	const href = useBrowseHref()
	const isAdmin = useAuthStore((state) => state.user?.isAdmin)
	const markForDeletion = useMarkForDeletion()
	const data = book.data

	return (
		<Screen
			title=""
			compactTitle={data?.title ?? ''}
			backTo={data ? href.series(data.seriesId!) : href.root}
			wide
			backdrop={data?.thumbnail?.url}
			onRefresh={book.refetch}
			refreshing={book.isRefetching}
		>
			{book.isError && <Text className="text-fill-danger">This book isn't available.</Text>}
			{data && (
				<View className="gap-6 tablet:flex-row">
					<View className="w-48 self-center tablet:w-64 tablet:self-start">
						<Cover thumbnail={data.thumbnail} title={data.title ?? ''} detail progress={readingPercentage(data.progress)} />
					</View>

					<View className="max-w-4xl flex-1 gap-5">
						<View className="gap-1">
							<Pressable onPress={() => router.push(href.series(data.seriesId!))} role="link" className="self-start">
								<Text className="font-medium text-foreground-brand">{data.seriesName}</Text>
							</Pressable>
							<Text className="text-3xl font-extrabold tablet:text-4xl">{data.title}</Text>
							<Text className="text-foreground-muted">{subtitle(data)}</Text>
						</View>

						<ReadButton book={data} />
						<MarkButtons target="book" id={data.id!} favorite={data.favorite} wantToRead={data.wantToRead} />
						<EditableTags target="book" id={data.id!} tags={data.tags ?? []} />

						{data.summary && <Text className="leading-relaxed">{data.summary}</Text>}

						{!!data.genres?.length && (
							<View className="flex-row flex-wrap gap-2">
								{data.genres.map((genre) => (
									<View key={genre} className="squircle rounded-full bg-background-surface px-3 py-1">
										<Text size="sm">{genre}</Text>
									</View>
								))}
							</View>
						)}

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

						{isAdmin && (
							<ListGroup>
								<ListRow
									icon={Trash2}
									label="Mark for deletion"
									destructive
									onPress={() => markForDeletion([data.id!]).then((marked) => marked && router.replace(href.series(data.seriesId!)))}
								/>
							</ListGroup>
						)}
					</View>
				</View>
			)}
		</Screen>
	)
}

/** Read / Continue (page 12 of 40; e-books: 45 % read) / Read again. */
function ReadButton({ book }: { book: BookDetailDto }) {
	const isEpub = book.kind === 'Epub'
	const progress = book.progress
	const reading = progress && !progress.finished
	const label = reading ? 'Continue reading' : progress?.finished ? 'Read again' : 'Read'

	return (
		<View className="flex-row flex-wrap items-center gap-3">
			<Button variant="brand" onPress={() => router.push(`/read/${book.id}`)} className="flex-row gap-2">
				<Icon as={BookOpen} size={18} className="text-foreground-on-fill" />
				<Text>{label}</Text>
			</Button>
			<Text className="text-foreground-muted">
				{reading
					? isEpub
						? `${Math.round(progress.percentage ?? 0)}% read`
						: `Page ${progress.page} of ${book.pageCount}`
					: progress?.finished
						? 'Finished'
						: isEpub
							? 'E-book'
							: `${book.pageCount} pages`}
			</Text>
		</View>
	)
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

/** Label/value pairs in a card: two columns on wider screens, one on phones. */
function DetailGrid({ title, rows }: { title: string; rows: DetailRow[] }) {
	return (
		<View className="gap-2">
			<Text size="sm" className="px-1 font-semibold uppercase text-foreground-muted">
				{title}
			</Text>
			<View className="squircle flex-row flex-wrap rounded-xl bg-background-surface px-4 py-2">
				{rows.map((row) => (
					<View key={row.label} className={cn('w-full gap-0.5 py-2', !row.wide && 'tablet:w-1/2 tablet:pr-4')}>
						<Text size="xs" className="text-foreground-muted">
							{row.label}
						</Text>
						<Text size="sm" selectable>
							{row.value}
						</Text>
					</View>
				))}
			</View>
		</View>
	)
}

/** "#1 · Vol. 2 · March 1987" */
function subtitle(book: BookDetailDto): string {
	const parts: string[] = []
	if (book.number) {
		parts.push(`#${book.number}`)
	}
	if (book.volume) {
		parts.push(`Vol. ${book.volume}`)
	}
	if (book.year) {
		parts.push(
			book.month ? new Date(book.year, book.month - 1).toLocaleDateString(undefined, { month: 'long', year: 'numeric' }) : String(book.year),
		)
	}
	return parts.join(' · ')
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
