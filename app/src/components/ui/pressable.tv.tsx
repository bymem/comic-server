import { type ComponentRef, forwardRef, useContext } from 'react'
import { Pressable as RNPressable, type PressableProps } from 'react-native'

import { TVFocusedContext, useFocusTint } from '~/components/ui/focusLook'
import { tvPreferredFocus } from '~/lib/tvFirstFocus'
import { useTVFocus } from '~/lib/tvFocus'

export { FocusOverlay, TVFocusedContext, useFocusTint } from '~/components/ui/focusLook'

type Props = PressableProps & {
	/**
	 * TV: how the control shows that the remote is on it; the control itself reacts, there is no ring.
	 * `lift` (the default): a little larger. `row`: a light background, for full-width rows.
	 * `self`: nothing here, the content shows it (a cover lights up, a pill expands) through TVFocusedContext.
	 * Content inside reads TVFocusedContext in every mode (a round button's face lights up).
	 */
	tvFocus?: 'lift' | 'row' | 'self'
}

const liftStyle = { transform: [{ scale: 1.08 }] }

/**
 * React Native's Pressable with the TV focus look built in, so every control shows where the remote is.
 * It also takes the remote's first focus when it's the first item of a list (TVFirstFocus).
 * (pressable.tsx elsewhere: the plain Pressable.)
 */
export const Pressable = forwardRef<ComponentRef<typeof RNPressable>, Props>(({ tvFocus = 'lift', style, onFocus, onBlur, children, ...props }, ref) => {
	const { focused, focusProps } = useTVFocus({ onFocus, onBlur })
	const first = useContext(tvPreferredFocus)
	// A row lights up in the theme colour, fainter than a face's overlay
	const rowTint = useFocusTint('40')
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
