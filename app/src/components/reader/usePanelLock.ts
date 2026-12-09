import { useEffect, useState } from 'react'

/** How long page turning stays off after a panel closes: iPhone Safari sends a late click after a tap. */
const unlockDelayMs = 400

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
		const timer = setTimeout(() => setLingering(false), unlockDelayMs)
		return () => clearTimeout(timer)
	}, [open])
	return open || lingering
}
