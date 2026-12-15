import { useNavigation } from 'expo-router'
import { BookOpen } from 'lucide-react-native'
import { type ReactElement, type ReactNode, useCallback, useEffect, useRef } from 'react'
import { TVEventControl, type TVRemoteEvent, useTVEventHandler, View } from 'react-native'

import type { ReaderGesture, ReaderRemote } from '~/components/reader/ReaderTv'
import { RoundButton } from '~/components/RoundButton'
import { useTVBack } from '~/lib/useTVMenuKey'

export type { ReaderGesture, ReaderRemote }

/** How long the controls stay up without a press. */
const autoHideAfter = 5000

/**
 * TV (ReaderTv.tsx elsewhere): the remote in the image reader. Left and right turn pages; up and down move down
 * and up a tall page (zoomed in, fit width) or, in vertical mode, scroll (a short step when tapped, slowly while
 * held). The centre button shows or hides the controls, Play/Pause zooms in and out (a swipe on the touch surface
 * then moves the page). While the controls are up the remote moves between them instead; they go away by
 * themselves after a few seconds without a press (not while a sheet is open), with "Back to page", by moving down
 * past the page strip, or with Menu. With them away Menu goes back.
 */
export function useReaderRemote({ showBars, setShowBars, toggleBars, vertical, rtl, paged, scroller, actions, paused }: ReaderRemote) {
	const remote = useRef({ barsShown: false, toggleBars, paused })
	remote.current = { barsShown: showBars, toggleBars, paused }

	// The controls hide after a while without a press, as the TV's video player does
	const hideTimer = useRef<ReturnType<typeof setTimeout>>(undefined)
	const hideLater = useCallback(() => {
		clearTimeout(hideTimer.current)
		hideTimer.current = setTimeout(() => setShowBars(false), autoHideAfter)
	}, [setShowBars])
	useEffect(() => {
		if (showBars && !paused) {
			hideLater()
		} else {
			clearTimeout(hideTimer.current)
		}
		return () => clearTimeout(hideTimer.current)
	}, [showBars, paused, hideLater])

	const onRemote = useCallback(
		(event: TVRemoteEvent) => {
			// Controls up: the remote moves between them; every press keeps them up a while longer
			if (remote.current.barsShown) {
				if (!remote.current.paused) {
					hideLater()
				}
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
		[vertical, rtl, paged, scroller, actions, hideLater],
	)
	useTVEventHandler(onRemote)
	useTVBack(showBars, () => setShowBars(false))
	// While the controls are up the page stack keeps Menu to itself off (gestureEnabled; on tvOS through
	// patches/react-native-screens), so Menu reaches the line above instead of leaving the reader
	const navigation = useNavigation()
	useEffect(() => {
		navigation.setOptions({ gestureEnabled: !showBars })
	}, [navigation, showBars])
}

/** A button beside Close that puts the controls away, back to the page. */
export function HideControlsButton({ onPress }: { onPress: () => void }) {
	return <RoundButton icon={BookOpen} label="Back to page" onPress={onPress} />
}

/**
 * An invisible stop below the page strip: moving down past the strip lands on it, which puts the controls away
 * (the remote leaves the controls the way it came in).
 */
export function ControlsEdge({ onReach }: { onReach: () => void }) {
	return <View focusable onFocus={onReach} style={{ height: 2, width: '100%' }} />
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
