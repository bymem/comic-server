import { useQueryClient } from '@tanstack/react-query'

import { smartListsSetPins, useSmartListsList } from '~/api/generated'
import { queryPath } from '~/lib/queryPath'

/** Refreshes every smart-list query (lists, pages, Home rows). */
export function useRefreshSmartLists() {
	const queryClient = useQueryClient()
	return () => queryClient.invalidateQueries({ predicate: (query) => queryPath(query).startsWith('/api/v1/smart-lists') })
}

/** The smart lists pinned to Home, in order, and changing them (spec 6.4 "Pin to Home"). */
export function useSmartListPins() {
	const lists = useSmartListsList()
	const refresh = useRefreshSmartLists()
	const pinned = (lists.data ?? []).filter((list) => list.pinPosition != null).sort((a, b) => a.pinPosition! - b.pinPosition!)
	const ids = pinned.map((list) => list.id!)

	const save = async (next: string[]) => {
		await smartListsSetPins({ smartListIds: next })
		await refresh()
	}

	return {
		pinned,
		isPinned: (id: string) => ids.includes(id),
		/** Pinning adds the list as the last row on Home. */
		toggle: (id: string) => save(ids.includes(id) ? ids.filter((item) => item !== id) : [...ids, id]),
		reorder: save,
	}
}
