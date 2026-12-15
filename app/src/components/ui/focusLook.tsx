import { createContext } from 'react'
import { View } from 'react-native'

import { useAccentColor } from '~/lib/accent'
import { cn } from '~/lib/utils'

/* How a control shows the TV remote is on it; shared by pressable.tsx and pressable.tv.tsx (keyboard focus uses it too). */

/** TV: true inside a control while the remote is on it, so its face can show it (Cover, FrostedCircle). */
export const TVFocusedContext = createContext(false)

/** TV: the theme colour, see-through, that whatever the remote is on is tinted with (`alpha` as two hex digits). */
export function useFocusTint(alpha = '66'): string {
	return `${useAccentColor()}${alpha}`
}

/** TV: the theme-coloured layer over a focused face (a cover, a round button, an avatar); `className` shapes it. */
export function FocusOverlay({ className }: { className?: string }) {
	const tint = useFocusTint()
	return <View className={cn('absolute inset-0', className)} style={{ backgroundColor: tint }} pointerEvents="none" />
}
