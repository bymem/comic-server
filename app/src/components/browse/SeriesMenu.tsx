import { useQueryClient } from '@tanstack/react-query'
import { CircleCheck, RotateCcw } from 'lucide-react-native'

import { errorMessage } from '~/api/fetcher'
import { BookSort, type SeriesDetailDto, seriesMarkRead, seriesMarkUnread } from '~/api/generated'
import type { SortField } from '~/components/browse/BrowseToolbar'
import { MenuItem } from '~/components/MenuButton'
import { confirm, showError } from '~/lib/confirm'

/** How a series' books can be sorted (SeriesScreen.tsx and SeriesScreen.tv.tsx). */
export const bookSorts: SortField<BookSort>[] = [
	{ value: BookSort.Number, label: 'Number' },
	{ value: BookSort.Title, label: 'Title' },
	{ value: BookSort.Added, label: 'Date added', descending: true },
]

/** For the Options menu: Mark all read, or Mark all unread once everything is read. */
export function MarkAllReadItem({ series }: { series: SeriesDetailDto }) {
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
