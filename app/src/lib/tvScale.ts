import { rem } from 'nativewind'
import { Platform } from 'react-native'

/**
 * TV: how much larger everything is than on a phone, so it reads from the couch. Phones, tablets and the web: 1.
 * Tailwind's spacing (rem) and text sizes follow it by themselves (rem is set below); fixed sizes in code
 * (icons, round buttons, covers) go through `tv()`.
 */
export const tvScale = Platform.isTV ? 1.5 : 1

/** NativeWind's rem on native (its default, 14) times the TV factor. */
export const remSize = 14 * tvScale

/** A fixed size, scaled for TV. */
export function tv(size: number) {
	return size * tvScale
}

// Imported once by the root layout, after global.css: every Tailwind rem size grows with it on TV
if (Platform.isTV) {
	rem.set(remSize)
}
