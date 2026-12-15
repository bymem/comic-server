import { usePreventRemove } from 'expo-router'
import { type ReactElement, type ReactNode, useCallback, useRef } from 'react'
import { TVEventControl, type TVRemoteEvent, useTVEventHandler, View } from 'react-native'

import type { ReaderGesture, ReaderRemote } from '~/components/reader/ReaderTv'
import { useTVBack } from '~/lib/useTVMenuKey'

export type { ReaderGesture, ReaderRemote }

/**
 * TV (ReaderTv.tsx elsewhere): the remote in the image reader. Left and right turn pages; up and down move down
 * and up a tall page (zoomed in, fit width) or, in vertical mode, scroll (a short step when tapped, slowly while
 * held). The centre button shows or hides the controls, Play/Pause zooms in and out (a swipe on the touch surface
 * then moves the page). While the controls are up the remote moves between them instead. Menu first puts the
 * controls away; with them away it goes back.
 */
export function useReaderRemote({ showBars, setShowBars, toggleBars, vertical, rtl, paged, scroller, actions }: ReaderRemote) {
	const remote = useRef({ barsShown: false, toggleBars })
	remote.current = { barsShown: showBars, toggleBars }
	const onRemote = useCallback(
		(event: TVRemoteEvent) => {
			if (remote.current.barsShown) {
				return
			}
			// A held Up/Down: scrolling starts on the key down (0) and stops on its release (1)
			if (vertical && (event.eventType === 'longDown' || event.eventType === 'longUp')) {
				const held = Number(event.eventKeyAction) === 0
				scroller.current?.glide(!held ? 0 : event.eventType === 'longDown' ? 1 : -1)
				return
			}
			// A press sends a key down (0) and a key up (1): act once, on the release
			if (Number(event.eventKeyAction) === 0) {
				return
			}
			if (event.eventType === 'down' || event.eventType === 'up') {
				if (vertical) {
					scroller.current?.step(event.eventType === 'down')
				} else {
					paged.current?.scroll(event.eventType === 'down')
				}
				return
			}
			const forward = rtl ? 'left' : 'right'
			const back = rtl ? 'right' : 'left'
			// Left and right turn pages; vertical mode has none to turn
			if (event.eventType === forward && !vertical) {
				actions.current.next()
			} else if (event.eventType === back && !vertical) {
				actions.current.previous()
			} else if (event.eventType === 'select') {
				remote.current.toggleBars()
			} else if (event.eventType === 'playPause' && !vertical) {
				paged.current?.toggleZoom()
			} else if (event.eventType === 'pan' && event.body) {
				paged.current?.pan(event.body.state, Number(event.body.x), Number(event.body.y))
			}
		},
		[vertical, rtl, paged, scroller, actions],
	)
	useTVEventHandler(onRemote)
	useTVBack(showBars, () => setShowBars(false))
	// The page stack takes Menu itself too and would leave the reader (on tvOS it ignores gestureEnabled): while the
	// controls are up, leaving is blocked. Menu's pop (the stack cancels it) puts the controls away instead; the
	// reader's own ways out (Close, the next book) go ahead
	usePreventRemove(showBars, ({ data, repeat }) => {
		setShowBars(false)
		if (data.action.type !== 'POP') {
			repeat()
		}
	})
}

/**
 * No touch, and tvOS has no pinch (attaching one crashes the app), so the gestures are left off. The page holds
 * the remote's focus (invisibly) while the controls are away: presses go to what's focused, and with nothing
 * focused tvOS takes Menu itself and closes the reader instead of asking it.
 */
export function ReaderFrame({ barsShown, children }: { barsShown: boolean; gesture?: ReaderGesture; children: ReactElement }) {
	return (
		<View focusable hasTVPreferredFocus={!barsShown} style={{ flex: 1 }}>
			{children}
		</View>
	)
}

/** A page in the vertical view: the remote's centre button shows the controls (useReaderRemote), so the page
 * takes no press; it would toggle them a second time, straight back off. */
export function TapPage({ children }: { onPress: () => void; disabled?: boolean; label: string; children: ReactNode }) {
	return children
}

/**
 * The remote's touch surface reports swipes as moves only while the page is zoomed in; otherwise swipes stay
 * with tvOS (moving the focus between the controls).
 */
export function setRemotePan(on: boolean) {
	if (on) {
		TVEventControl.enableTVPanGesture()
	} else {
		TVEventControl.disableTVPanGesture()
	}
}
