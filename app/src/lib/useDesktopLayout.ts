import { useSyncExternalStore } from 'react'
import { Platform, useWindowDimensions } from 'react-native'

import { tvScale } from '~/lib/tvScale'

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

/**
 * A tablet held sideways (touch layout, at least 600 wide on its short side, wider than tall): the tab bar
 * stands on the left as a rail instead of along the bottom, and pages make room for it.
 */
export function useSideRail(): boolean {
	const desktop = useDesktopLayout()
	const { width, height } = useWindowDimensions()
	// TV: its own navigation bar along the top instead
	return !Platform.isTV && !desktop && width > height && Math.min(width, height) >= 600
}

/** A control's size (a round button, a circle): about a fifth smaller on desktop, as dense as desktop apps; larger on TV. */
export function useControlSize(size: number): number {
	return useDesktopLayout() ? Math.round(size * 0.82) : size * tvScale
}
