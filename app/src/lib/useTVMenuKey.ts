import { router, usePathname } from 'expo-router'
import { useEffect, useRef } from 'react'
import { BackHandler, Platform, TVEventControl } from 'react-native'

/**
 * TV: the remote's Menu key goes back a page while there's one to go back to (the navigator handles it then).
 * On a first page it's left to tvOS, which leaves the app for the TV's home screen as usual.
 */
export function useTVMenuKey() {
	const pathname = usePathname()
	useEffect(() => {
		if (!Platform.isTV) {
			return
		}
		if (router.canGoBack()) {
			TVEventControl.enableTVMenuKey()
		} else {
			TVEventControl.disableTVMenuKey()
		}
	}, [pathname])
}

/**
 * TV: while `active`, the remote's Menu key runs `onBack` instead of going back a page or leaving the app
 * (closing a sheet, ending a mode, putting controls away). Afterwards Menu is left to tvOS again where
 * there's no page to go back to.
 */
export function useTVBack(active: boolean, onBack: () => void) {
	const onBackRef = useRef(onBack)
	onBackRef.current = onBack
	useEffect(() => {
		if (!Platform.isTV || !active) {
			return
		}
		TVEventControl.enableTVMenuKey()
		const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
			onBackRef.current()
			return true
		})
		return () => {
			subscription.remove()
			if (!router.canGoBack()) {
				TVEventControl.disableTVMenuKey()
			}
		}
	}, [active])
}
