import { useEffect } from 'react'
import { Platform } from 'react-native'

import { useSearchOverlay } from '~/stores/searchOverlay'

/**
 * Web shortcuts outside the reader (spec 1.7): `/` opens the search overlay with the cursor in the box.
 * Ignored while typing in a field. (The reader has its own keys.)
 */
export function useKeyboardShortcuts() {
	useEffect(() => {
		if (Platform.OS !== 'web') {
			return
		}

		const onKeyDown = (event: KeyboardEvent) => {
			const target = event.target as HTMLElement | null
			const typing = target?.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target?.tagName ?? '')
			if (event.key !== '/' || typing || event.ctrlKey || event.metaKey || event.altKey) {
				return
			}

			event.preventDefault()
			useSearchOverlay.getState().show()
			// It may already be open (its autofocus ran before), so focus the box once it's shown
			setTimeout(() => document.querySelector<HTMLInputElement>('input[aria-label="Search"]')?.focus(), 50)
		}

		window.addEventListener('keydown', onKeyDown)
		return () => window.removeEventListener('keydown', onKeyDown)
	}, [])
}
