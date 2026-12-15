import { useQueryClient } from '@tanstack/react-query'
import { Dimensions, Platform } from 'react-native'

import { getReaderSettingsGetQueryKey, ReaderDevice, type ReaderSettingsDto, readerSettingsSave, useReaderSettingsDefaults, useReaderSettingsGet } from '~/api/generated'
import { useDesktopLayout } from '~/lib/useDesktopLayout'

/**
 * The kind of device the reader settings are kept for. By the screen's size, not the window's, so turning a
 * tablet or resizing a window never switches to another set.
 */
function useReaderDevice(): ReaderDevice {
	const desktop = useDesktopLayout()
	if (Platform.isTV) {
		return ReaderDevice.Tv
	}
	if (desktop) {
		return ReaderDevice.Desktop
	}
	const screen = Dimensions.get('screen')
	return Math.min(screen.width, screen.height) >= 600 ? ReaderDevice.Tablet : ReaderDevice.Phone
}

/**
 * The user's reader settings for a library on this kind of device (spec 4.7): a phone, a tablet, a desktop and
 * a TV each keep their own. Changes apply at once and are saved in the background; if saving fails the saved
 * settings are loaded again.
 */
export function useReaderSettings(libraryId: string) {
	const queryClient = useQueryClient()
	const params = { device: useReaderDevice() }
	const queryKey = getReaderSettingsGetQueryKey(libraryId, params)
	const query = useReaderSettingsGet(libraryId, params, { query: { staleTime: Infinity, enabled: !!libraryId } })
	// What "reset to defaults" goes back to (they depend on the library's type)
	const defaults = useReaderSettingsDefaults(libraryId, { query: { staleTime: Infinity, enabled: !!libraryId } })

	const change = (patch: Partial<ReaderSettingsDto>) => {
		const next = { ...query.data, ...patch }
		queryClient.setQueryData(queryKey, next)
		readerSettingsSave(libraryId, next, params).catch(() => queryClient.invalidateQueries({ queryKey }))
	}

	return { settings: query.data, defaults: defaults.data, error: query.error, change }
}
