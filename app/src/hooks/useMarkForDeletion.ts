import { useQueryClient } from '@tanstack/react-query'

import { collectionsBatch } from '~/api/generated'
import { confirm } from '~/lib/confirm'

/**
 * Admin: marks books for deletion after asking (spec 2.7). They disappear for everyone at once; Settings →
 * Marked for deletion deletes them or takes the mark off. Resolves true when marked.
 */
export function useMarkForDeletion() {
	const queryClient = useQueryClient()
	return async (bookIds: string[]) => {
		const what = bookIds.length === 1 ? 'this book' : `${bookIds.length} books`
		if (!(await confirm(`Mark ${what} for deletion?`, 'Hidden for everyone right away. Delete or restore in Settings → Marked for deletion.', 'Mark'))) {
			return false
		}
		await collectionsBatch({ bookIds, action: 'MarkForDeletion' })
		await queryClient.invalidateQueries()
		return true
	}
}
