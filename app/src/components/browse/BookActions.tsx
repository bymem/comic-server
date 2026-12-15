import { useQueryClient } from '@tanstack/react-query'
import { router } from 'expo-router'
import { BookCheck, BookmarkCheck, BookmarkMinus, BookmarkPlus, BookOpen, BookX, Heart, HeartOff, ImageIcon, ListPlus, ShieldCheck, Tag, Trash2 } from 'lucide-react-native'
import { useState } from 'react'
import { ActivityIndicator, ScrollView } from 'react-native'

import { type BookBatchAction, collectionsBatch, seriesSetAgeRating, tagsSetBookTags, tagsSetSeriesTags, useBooksGet, useSeriesGet } from '~/api/generated'
import { SeriesCoverSheet } from '~/components/browse/CoverPicker'
import { ReadingListPicker } from '~/components/browse/ReadingListPicker'
import { ApplyTagsSheet, TagEditorSheet, useCanEditTags } from '~/components/browse/Tags'
import { Chips } from '~/components/Chips'
import { ListGroup, ListRow } from '~/components/List'
import { Sheet } from '~/components/Sheet'
import { Text } from '~/components/ui'
import { useMarkForDeletion, useMarkSeriesForDeletion } from '~/hooks/useMarkForDeletion'
import { useSetMark } from '~/hooks/useMarks'
import { ageChoices, ageLabel } from '~/lib/ageRatings'
import { useAuthStore } from '~/stores/auth'

/** After an action on books: everything that shows books, marks or progress is refreshed. */
function useRefreshAll() {
	const queryClient = useQueryClient()
	return () => queryClient.invalidateQueries()
}

/** The long-press menu of a book card (spec 6.2–6.6): read, heart, want to read, reading list, read/unread, tags, mark for deletion (admin). */
export function BookMenuSheet({ bookId, onClose }: { bookId: string; onClose: () => void }) {
	const book = useBooksGet(bookId)
	const setMark = useSetMark()
	const refreshAll = useRefreshAll()
	const canEditTags = useCanEditTags()
	const isAdmin = useAuthStore((state) => state.user?.isAdmin)
	const markForDeletion = useMarkForDeletion()
	const [step, setStep] = useState<'menu' | 'list' | 'tags'>('menu')
	const data = book.data

	if (step === 'list') {
		return <ReadingListPicker bookIds={[bookId]} onClose={onClose} />
	}
	if (step === 'tags' && data) {
		return <TagEditorSheet title="Tags" initial={data.tags ?? []} onSave={(names) => tagsSetBookTags(bookId, { names }).then(refreshAll)} onClose={onClose} />
	}

	const run = async (action: () => Promise<unknown>) => {
		await action()
		refreshAll()
		onClose()
	}
	const finished = !!data?.progress?.finished

	return (
		<Sheet title={data?.title ?? ''} onClose={onClose}>
			{!data && <ActivityIndicator />}
			{data && (
				<ScrollView className="-mx-5 grow-0 tablet:-mx-6 desktop:-mx-5" contentContainerClassName="px-5 tablet:px-6 desktop:px-5">
<ListGroup plain>
					<ListRow icon={BookOpen} label={data.progress && !finished ? 'Continue reading' : 'Read'} onPress={() => run(async () => router.push(`/read/${bookId}`))} />
					<ListRow
						icon={data.favorite ? HeartOff : Heart}
						label={data.favorite ? 'Remove from favorites' : 'Add to favorites'}
						onPress={() => run(() => setMark('favorite', 'book', bookId, !data.favorite))}
					/>
					<ListRow
						icon={data.wantToRead ? BookmarkMinus : BookmarkPlus}
						label={data.wantToRead ? 'Remove from want to read' : 'Want to read'}
						onPress={() => run(() => setMark('wantToRead', 'book', bookId, !data.wantToRead))}
					/>
					<ListRow icon={ListPlus} label="Add to reading list" onPress={() => setStep('list')} />
					<ListRow
						icon={finished ? BookX : BookCheck}
						label={finished ? 'Mark as unread' : 'Mark as read'}
						onPress={() => run(() => collectionsBatch({ bookIds: [bookId], action: finished ? 'MarkUnread' : 'MarkRead' }))}
					/>
					{canEditTags && <ListRow icon={Tag} label="Edit tags" onPress={() => setStep('tags')} />}
					{isAdmin && (
						<ListRow icon={Trash2} label="Mark for deletion" destructive onPress={() => markForDeletion([bookId]).then((marked) => marked && onClose())} />
					)}
				</ListGroup>
</ScrollView>
			)}
		</Sheet>
	)
}

/** The long-press menu of a series card: heart, want to read, tags. */
export function SeriesMenuSheet({ seriesId, onClose }: { seriesId: string; onClose: () => void }) {
	const series = useSeriesGet(seriesId)
	const setMark = useSetMark()
	const refreshAll = useRefreshAll()
	const canEditTags = useCanEditTags()
	const isAdmin = useAuthStore((state) => state.user?.isAdmin)
	const [editingTags, setEditingTags] = useState(false)
	const [rating, setRating] = useState(false)
	const [choosingCover, setChoosingCover] = useState(false)
	const markSeriesForDeletion = useMarkSeriesForDeletion()
	const data = series.data

	if (choosingCover && data) {
		return <SeriesCoverSheet seriesId={seriesId} coverBookId={data.coverBookId} onClose={onClose} />
	}

	if (editingTags && data) {
		return <TagEditorSheet title="Tags" initial={data.tags ?? []} onSave={(names) => tagsSetSeriesTags(seriesId, { names }).then(refreshAll)} onClose={onClose} />
	}
	if (rating && data) {
		return (
			<Sheet title="Age rating" onClose={onClose}>
				<Text className="text-foreground-muted">Wins over the ratings inside the files, for every book in “{data.name}”.</Text>
				<Chips
					options={[{ value: -1, label: 'From the files' }, ...ageChoices.map((age) => ({ value: age, label: ageLabel(age) }))]}
					selected={[data.ageRatingOverride ?? -1]}
					onToggle={async (value) => {
						await seriesSetAgeRating(seriesId, { minimumAge: value === -1 ? null : value })
						await refreshAll()
						onClose()
					}}
					label="Age rating"
				/>
			</Sheet>
		)
	}

	const run = async (action: () => Promise<unknown>) => {
		await action()
		onClose()
	}

	return (
		<Sheet title={data?.name ?? ''} onClose={onClose}>
			{!data && <ActivityIndicator />}
			{data && (
				<ScrollView className="-mx-5 grow-0 tablet:-mx-6 desktop:-mx-5" contentContainerClassName="px-5 tablet:px-6 desktop:px-5">
<ListGroup plain>
					<ListRow
						icon={data.favorite ? HeartOff : Heart}
						label={data.favorite ? 'Remove from favorites' : 'Add to favorites'}
						onPress={() => run(() => setMark('favorite', 'series', seriesId, !data.favorite))}
					/>
					<ListRow
						icon={data.wantToRead ? BookmarkMinus : BookmarkPlus}
						label={data.wantToRead ? 'Remove from want to read' : 'Want to read'}
						onPress={() => run(() => setMark('wantToRead', 'series', seriesId, !data.wantToRead))}
					/>
					{canEditTags && <ListRow icon={Tag} label="Edit tags" onPress={() => setEditingTags(true)} />}
					{isAdmin && (
						<ListRow
							icon={ShieldCheck}
							label="Age rating"
							value={data.ageRatingOverride != null ? ageLabel(data.ageRatingOverride) : 'From the files'}
							onPress={() => setRating(true)}
						/>
					)}
					{isAdmin && <ListRow icon={ImageIcon} label="Choose cover" onPress={() => setChoosingCover(true)} />}
					{isAdmin && (
						<ListRow icon={Trash2} label="Mark for deletion" destructive onPress={() => markSeriesForDeletion(data).then((marked) => marked && onClose())} />
					)}
				</ListGroup>
</ScrollView>
			)}
		</Sheet>
	)
}

const batchActions: { action: BookBatchAction; label: string; icon: typeof Heart }[] = [
	{ action: 'MarkRead', label: 'Mark as read', icon: BookCheck },
	{ action: 'MarkUnread', label: 'Mark as unread', icon: BookX },
	{ action: 'Favorite', label: 'Add to favorites', icon: Heart },
	{ action: 'Unfavorite', label: 'Remove from favorites', icon: HeartOff },
	{ action: 'WantToRead', label: 'Want to read', icon: BookmarkCheck },
	{ action: 'DontWantToRead', label: 'Remove from want to read', icon: BookmarkMinus },
]

/** Select mode's actions on the chosen books (spec 6.6). `onDone` ends select mode. */
export function BatchActionsSheet({ bookIds, onClose, onDone }: { bookIds: string[]; onClose: () => void; onDone: () => void }) {
	const refreshAll = useRefreshAll()
	const canEditTags = useCanEditTags()
	const isAdmin = useAuthStore((state) => state.user?.isAdmin)
	const markForDeletion = useMarkForDeletion()
	const [step, setStep] = useState<'menu' | 'list' | 'tags'>('menu')
	const [busy, setBusy] = useState(false)
	const [error, setError] = useState<string>()

	if (step === 'list') {
		return <ReadingListPicker bookIds={bookIds} onClose={onDone} />
	}
	if (step === 'tags') {
		return <ApplyTagsSheet bookIds={bookIds} onClose={onDone} />
	}

	const run = async (action: BookBatchAction) => {
		setBusy(true)
		try {
			await collectionsBatch({ bookIds, action })
			refreshAll()
			onDone()
		} catch {
			setError("That didn't work. Try again.")
			setBusy(false)
		}
	}

	return (
		<Sheet title={bookIds.length === 1 ? '1 book' : `${bookIds.length} books`} onClose={onClose}>
			<ScrollView className="-mx-5 grow-0 tablet:-mx-6 desktop:-mx-5" contentContainerClassName="px-5 tablet:px-6 desktop:px-5">
<ListGroup plain>
				<ListRow icon={ListPlus} label="Add to reading list" onPress={() => setStep('list')} />
				{batchActions.map((item) => (
					<ListRow key={item.action} icon={item.icon} label={item.label} onPress={busy ? undefined : () => run(item.action)} />
				))}
				{canEditTags && <ListRow icon={Tag} label="Add or remove tags" onPress={() => setStep('tags')} />}
				{isAdmin && (
					<ListRow icon={Trash2} label="Mark for deletion" destructive onPress={busy ? undefined : () => markForDeletion(bookIds).then((marked) => marked && onDone())} />
				)}
			</ListGroup>
</ScrollView>
			{busy && <ActivityIndicator />}
			{error && <Text className="text-fill-danger">{error}</Text>}
		</Sheet>
	)
}
