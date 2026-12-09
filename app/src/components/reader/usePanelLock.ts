import { useEffect, useState } from 'react'

/** How long after a tap iPhone Safari can still send its late click; taps within it are ignored where they'd do harm. */
export const lateClickMs = 400

/**
 * True while a panel (settings, bookmarks, contents) is open over a reader, and a moment after it closes,
 * so taps, swipes and keys meant for the panel never turn the page underneath.
 */
export function usePanelLock(open: boolean) {
	const [lingering, setLingering] = useState(false)
	useEffect(() => {
		if (open) {
			setLingering(true)
			return
		}
		const timer = setTimeout(() => setLingering(false), lateClickMs)
		return () => clearTimeout(timer)
	}, [open])
	return open || lingering
}
