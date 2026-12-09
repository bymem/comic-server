import { useQueryClient } from '@tanstack/react-query'

import { getReaderSettingsGetQueryKey, type ReaderSettingsDto, readerSettingsSave, useReaderSettingsDefaults, useReaderSettingsGet } from '~/api/generated'

/**
 * The user's reader settings for a library (spec 4.7). Changes apply at once and are saved in the
 * background; if saving fails the saved settings are loaded again.
 */
export function useReaderSettings(libraryId: string) {
	const queryClient = useQueryClient()
	const queryKey = getReaderSettingsGetQueryKey(libraryId)
	const query = useReaderSettingsGet(libraryId, { query: { staleTime: Infinity, enabled: !!libraryId } })
	// What "reset to defaults" goes back to (they depend on the library's type)
	const defaults = useReaderSettingsDefaults(libraryId, { query: { staleTime: Infinity, enabled: !!libraryId } })

	const change = (patch: Partial<ReaderSettingsDto>) => {
		const next = { ...query.data, ...patch }
		queryClient.setQueryData(queryKey, next)
		readerSettingsSave(libraryId, next).catch(() => queryClient.invalidateQueries({ queryKey }))
	}

	return { settings: query.data, defaults: defaults.data, error: query.error, change }
}
