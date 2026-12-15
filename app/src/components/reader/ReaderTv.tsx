import type { ReactElement, ReactNode, RefObject } from 'react'
import { Pressable } from 'react-native'
import { GestureDetector, type useSimultaneousGestures } from 'react-native-gesture-handler'

import type { PagedHandle } from '~/components/reader/PagedView'
import type { VerticalHandle } from '~/components/reader/VerticalView'

/**
 * The image reader's remote-control parts, which only the TV has (ReaderTv.tv.tsx). Here, for the web and
 * phones: touch and the keyboard instead.
 */

/** The page view's touch gestures. */
export type ReaderGesture = ReturnType<typeof useSimultaneousGestures>

export type ReaderRemote = {
	showBars: boolean
	setShowBars: (shown: boolean) => void
	toggleBars: () => void
	vertical: boolean
	rtl: boolean
	paged: RefObject<PagedHandle | null>
	scroller: RefObject<VerticalHandle | null>
	actions: RefObject<{ next: () => void; previous: () => void; close: () => void }>
	/** A sheet (settings, bookmarks) is open over the controls: they stay up meanwhile. */
	paused: boolean
}

/** The TV remote turning pages; nothing here. */
export function useReaderRemote(_: ReaderRemote) {}

/** The page view with its touch gestures (pinch, pan, taps). */
export function ReaderFrame({ gesture, children }: { barsShown: boolean; gesture?: ReaderGesture; children: ReactElement }) {
	return gesture ? <GestureDetector gesture={gesture}>{children}</GestureDetector> : children
}

/** A page in the vertical view: a tap shows or hides the controls. */
export function TapPage({ onPress, disabled, label, children }: { onPress: () => void; disabled?: boolean; label: string; children: ReactNode }) {
	return (
		<Pressable onPress={onPress} disabled={disabled} aria-label={label}>
			{children}
		</Pressable>
	)
}

/** TV: a button beside Close that puts the controls away; touch and the mouse tap the page instead. */
export function HideControlsButton(_: { onPress: () => void }) {
	return null
}

/** TV: an invisible stop below the controls; moving down onto it puts them away. Nothing here. */
export function ControlsEdge(_: { onReach: () => void }) {
	return null
}

/** The remote's touch surface moving a zoomed page; nothing here. */
export function setRemotePan(_: boolean) {}
