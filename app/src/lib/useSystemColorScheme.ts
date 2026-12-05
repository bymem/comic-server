import { colorScheme } from 'nativewind'
import { useEffect } from 'react'
import { Platform } from 'react-native'

/**
 * Light/dark follows the device. Native: NativeWind follows the OS by itself. Web: the tokens switch on a
 * `dark` class (global.css), which NativeWind only sets when told explicitly, so mirror the browser's setting.
 */
export function useSystemColorScheme() {
	useEffect(() => {
		if (Platform.OS !== 'web') {
			colorScheme.set('system')
			return
		}

		const query = window.matchMedia('(prefers-color-scheme: dark)')
		const apply = () => colorScheme.set(query.matches ? 'dark' : 'light')
		apply()
		query.addEventListener('change', apply)
		return () => query.removeEventListener('change', apply)
	}, [])
}
