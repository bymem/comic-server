import { useQueryClient } from '@tanstack/react-query'
import { LayoutPanelLeft, RefreshCw } from 'lucide-react-native'
import { View } from 'react-native'

import { errorMessage } from '~/api/fetcher'
import { getPanelsStatusQueryKey, type PanelsStatusParams, type PanelStatusDto, panelsFind, usePanelsStatus } from '~/api/generated'
import { ListGroup, ListRow } from '~/components/List'
import { MenuDivider, MenuHeading, MenuItem } from '~/components/MenuButton'
import { Button, Text } from '~/components/ui'
import { confirm, showError } from '~/lib/confirm'

/** One book, a series (with the folders inside it) or a library. */
type Scope = Pick<PanelsStatusParams, 'BookId' | 'SeriesId' | 'LibraryId'>

/**
 * Finding panels ahead of reading (admins): how far it is with the current Panel detection setting, and finding
 * the missing ones or all of them again. Asked again every few seconds while books are waiting.
 */
function usePanelScan(scope: Scope) {
	const queryClient = useQueryClient()
	const status = usePanelsStatus(scope, { query: { staleTime: 0, refetchInterval: (query) => ((query.state.data?.queued ?? 0) > 0 ? 3000 : false) } })
	const data = status.data
	const single = scope.BookId != null

	const find = async (again: boolean) => {
		// Again on more than one book can be a lot of work for the server
		if (again && !single && !(await confirm('Find all panels again?', 'Every book is looked at again, one after the other, in the background.', 'Find again'))) {
			return
		}

		try {
			const result = await panelsFind({ bookId: scope.BookId, seriesId: scope.SeriesId, libraryId: scope.LibraryId, again })
			queryClient.setQueryData(getPanelsStatusQueryKey(scope), result)
		} catch (e) {
			showError('Couldn’t find panels', errorMessage(e))
		}
	}

	return { data, text: data ? statusText(data, single) : 'Panels…', find }
}

function statusText(data: PanelStatusDto, single: boolean): string {
	const queued = data.queued ?? 0
	const done = data.done ?? 0
	if (single) {
		if (queued > 0) {
			return 'Finding panels…'
		}

		return done > 0 ? `Panels on ${data.pagesWithPanels} of ${data.pages} pages` : 'Panels not found yet'
	}

	if (queued > 0) {
		return `Finding panels… ${queued} ${queued === 1 ? 'book' : 'books'} to go`
	}

	return `Panels found for ${done} of ${data.books} books`
}

/** The status and actions as rows of a ⋯ menu (a book's, a series'). */
export function PanelsMenuItems(scope: Scope) {
	const { data, text, find } = usePanelScan(scope)
	const queued = (data?.queued ?? 0) > 0
	const missing = (data?.done ?? 0) < (data?.books ?? 0)
	if (data && !data.books) {
		return null
	}

	return (
		<>
			<MenuDivider />
			<MenuHeading>{text}</MenuHeading>
			{data && !queued && missing && <MenuItem icon={LayoutPanelLeft} label={scope.BookId ? 'Find panels' : 'Find missing panels'} onPress={() => find(false)} />}
			{data && !queued && (data.done ?? 0) > 0 && <MenuItem icon={RefreshCw} label="Find panels again" onPress={() => find(true)} />}
		</>
	)
}

/** The status and actions as a settings group (a library's settings). */
export function PanelsGroup(scope: Scope) {
	const { data, text, find } = usePanelScan(scope)
	if (!data?.books) {
		return null
	}

	const queued = (data.queued ?? 0) > 0
	return (
		<ListGroup title="Panels" footer="Finds the panels for reading panel by panel ahead of time, one book after the other in the background, with the server’s Panel detection setting. Otherwise each book’s panels are found when it’s first read that way.">
			<ListRow label={text} />
			{!queued && (
				<View className="flex-row gap-2 p-4">
					{(data.done ?? 0) < (data.books ?? 0) && (
						<Button variant="brand" size="sm" onPress={() => find(false)}>
							<Text>Find missing panels</Text>
						</Button>
					)}
					{(data.done ?? 0) > 0 && (
						<Button variant="outline" size="sm" onPress={() => find(true)}>
							<Text>Find all again</Text>
						</Button>
					)}
				</View>
			)}
		</ListGroup>
	)
}
