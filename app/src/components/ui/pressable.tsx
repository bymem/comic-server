import { type ComponentRef, createContext, forwardRef, useContext } from 'react'
import { Platform, Pressable as RNPressable, type PressableProps, View } from 'react-native'

import { useAccentColor } from '~/lib/accent'

import { tvPreferredFocus } from '~/lib/tvFirstFocus'
import { useTVFocus } from '~/lib/tvFocus'
import { cn } from '~/lib/utils'

type Props = PressableProps & {
	/**
	 * TV: how the control shows that the remote is on it; the control itself reacts, there is no ring.
	 * `lift` (the default): a little larger. `row`: a light background, for full-width rows.
	 * `self`: nothing here, the content shows it (a cover lights up, a pill expands) through TVFocusedContext.
	 * Content inside reads TVFocusedContext in every mode (a round button's face lights up).
	 */
	tvFocus?: 'lift' | 'row' | 'self'
}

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

const liftStyle = { transform: [{ scale: 1.08 }] }

/**
 * React Native's Pressable with the TV focus look built in, so every control shows where the remote is.
 * It also takes the remote's first focus when it's the first item of a list (TVFirstFocus).
 * Phones, tablets and the web: the plain Pressable.
 */
export const Pressable = forwardRef<ComponentRef<typeof RNPressable>, Props>(({ tvFocus = 'lift', style, onFocus, onBlur, children, ...props }, ref) => {
	const { focused, focusProps } = useTVFocus({ onFocus, onBlur })
	const first = useContext(tvPreferredFocus)
	// A row lights up in the theme colour, fainter than a face's overlay
	const rowTint = useFocusTint('40')
	if (!Platform.isTV) {
		return <RNPressable ref={ref} style={style} onFocus={onFocus} onBlur={onBlur} children={children} {...props} />
	}
	const look = !focused ? undefined : tvFocus === 'row' ? { backgroundColor: rowTint } : tvFocus === 'lift' ? liftStyle : undefined
	return (
		<RNPressable
			ref={ref}
			style={typeof style === 'function' ? (state) => [style(state), look] : [style, look]}
			hasTVPreferredFocus={first || undefined}
			{...focusProps}
			{...props}
		>
			{(state) => (
				// The first-focus mark is for this control only, not for controls inside it
				<tvPreferredFocus.Provider value={false}>
					<TVFocusedContext.Provider value={focused}>{typeof children === 'function' ? children(state) : children}</TVFocusedContext.Provider>
				</tvPreferredFocus.Provider>
			)}
		</RNPressable>
	)
})
Pressable.displayName = 'Pressable'
