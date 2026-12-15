import { type ComponentRef, forwardRef } from 'react'
import { Pressable as RNPressable, type PressableProps } from 'react-native'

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

/**
 * React Native's Pressable, taking the same props as the TV's (pressable.tv.tsx), where it shows where the remote is.
 * Phones, tablets and the web: the plain Pressable.
 */
export const Pressable = forwardRef<ComponentRef<typeof RNPressable>, Props>(({ tvFocus: _tvFocus, ...props }, ref) => <RNPressable ref={ref} {...props} />)
Pressable.displayName = 'Pressable'
