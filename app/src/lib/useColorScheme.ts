import { colorScheme } from 'nativewind'
import { useEffect } from 'react'
import { Platform } from 'react-native'

import { useAppearanceStore } from '~/stores/appearance'

/**
 * Applies Settings → Appearance: light, dark, or follow the device (TV: always dark). Native: NativeWind follows the OS by
 * itself. Web: the tokens switch on a `dark` class (global.css), which NativeWind only sets when told
 * explicitly, so mirror the browser's setting.
 */
export function useColorScheme() {
	const theme = useAppearanceStore((state) => state.theme)

	useEffect(() => {
		// TV: always dark, whatever the TV or the setting says
		if (Platform.isTV) {
			colorScheme.set('dark')
			return
		}
		if (theme !== 'system') {
			colorScheme.set(theme)
			return
		}
		if (Platform.OS !== 'web') {
			colorScheme.set('system')
			return
		}

		const query = window.matchMedia('(prefers-color-scheme: dark)')
		const apply = () => colorScheme.set(query.matches ? 'dark' : 'light')
		apply()
		query.addEventListener('change', apply)
		return () => query.removeEventListener('change', apply)
	}, [theme])
}
