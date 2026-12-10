import { useEffect, useState } from 'react'
import { Platform } from 'react-native'

import { useDesktopLayout } from '~/lib/useDesktopLayout'

/** No zooming while a login or first-run page is open (Safari zooms into fields and on taps); back to normal after. */
export function useNoZoom() {
	useEffect(() => {
		if (Platform.OS !== 'web') {
			return
		}
		const meta = document.querySelector('meta[name="viewport"]')
		const before = meta?.getAttribute('content')
		meta?.setAttribute('content', `${before ?? 'width=device-width, initial-scale=1'}, maximum-scale=1, user-scalable=no`)
		return () => {
			if (before != null) {
				meta?.setAttribute('content', before)
			}
		}
	}, [])
}

/**
 * How much of the screen the keyboard (and the passwords bar) covers in a phone browser. Safari on the iPhone
 * doesn't move the page for it, so what sits at the bottom lifts by this much. Always 0 in the installed app,
 * where KeyboardAvoidingView does the job.
 */
export function useWebKeyboard() {
	const [keyboard, setKeyboard] = useState(0)
	useEffect(() => {
		if (Platform.OS !== 'web' || !window.visualViewport) {
			return
		}
		const viewport = window.visualViewport
		const update = () => setKeyboard(Math.max(0, Math.round(window.innerHeight - viewport.height - viewport.offsetTop)))
		viewport.addEventListener('resize', update)
		viewport.addEventListener('scroll', update)
		update()
		return () => {
			viewport.removeEventListener('resize', update)
			viewport.removeEventListener('scroll', update)
		}
	}, [])
	return keyboard
}

/**
 * Web: a page's content only uses the height left with the browser's bars showing (Safari's floating bar covers the rest).
 * Not on desktop, where the page sits in a card (LoginFrame).
 */
export function useSmallViewport() {
	const desktop = useDesktopLayout()
	return Platform.OS === 'web' && !desktop ? { flexGrow: 0, minHeight: '100svh' as unknown as number } : {}
}

const homeScreenApp = Platform.OS === 'web' && window.matchMedia('(display-mode: standalone)').matches

/**
 * Extra room under the login pages' content: in the home screen app, where it otherwise sits low by the home bar,
 * and in the desktop card, so the button isn't on the card's edge.
 */
export function useLoginLift() {
	const desktop = useDesktopLayout()
	return homeScreenApp || desktop ? 24 : 0
}
