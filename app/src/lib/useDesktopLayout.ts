import { useSyncExternalStore } from 'react'
import { Platform } from 'react-native'

// A mouse or trackpad as the main pointer. iPad (in Safari too) reports touch here, even with a trackpad.
const query =
	Platform.OS === 'web' && typeof window !== 'undefined' ? window.matchMedia('(hover: hover) and (pointer: fine)') : null

function subscribe(onChange: () => void) {
	query?.addEventListener('change', onChange)
	return () => query?.removeEventListener('change', onChange)
}

/**
 * True for the desktop layout (sidebar, hover states), false for the touch layout (tab bar).
 * Chosen by input type, not width, so iPad landscape keeps the touch layout (spec 1.3).
 */
export function useDesktopLayout(): boolean {
	return useSyncExternalStore(
		subscribe,
		() => query?.matches ?? false,
		() => false,
	)
}
