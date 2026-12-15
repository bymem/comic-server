import { useState } from 'react'
import { Platform, type ViewStyle } from 'react-native'


type FocusHandlers<E> = {
	onFocus?: ((event: E) => void) | null
	onBlur?: ((event: E) => void) | null
}

/**
 * TV: whether the remote is on this control, and the look that shows it: a little larger (no ring; the control
 * also changes its own colour where that suits it). Pass the control's own onFocus/onBlur in; spread
 * `focusProps` on it instead. Phones, tablets and the web: nothing changes.
 */
export function useTVFocus<E>({ onFocus, onBlur }: FocusHandlers<E>) {
	const [focused, setFocused] = useState(false)

	if (!Platform.isTV) {
		return { focused: false, focusProps: {}, focusStyle: undefined }
	}

	const focusProps = {
		onFocus: (event: E) => {
			setFocused(true)
			onFocus?.(event)
		},
		onBlur: (event: E) => {
			setFocused(false)
			onBlur?.(event)
		},
	}
	const focusStyle: ViewStyle | undefined = focused ? { transform: [{ scale: 1.08 }] } : undefined
	return { focused, focusProps, focusStyle }
}
