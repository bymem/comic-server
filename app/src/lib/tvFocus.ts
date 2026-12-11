import { useState } from 'react'
import { Platform, type ViewStyle } from 'react-native'

import { useAccentColor } from '~/lib/accent'

type FocusHandlers<E> = {
	onFocus?: ((event: E) => void) | null
	onBlur?: ((event: E) => void) | null
}

/**
 * TV: whether the remote is on this control, and the look that shows it: a ring in the accent colour (set off
 * from the control, so it shows round a brand-coloured button too) and a little larger. Pass the control's own
 * onFocus/onBlur in; spread `focusProps` on it instead. Phones, tablets and the web: nothing changes.
 */
export function useTVFocus<E>({ onFocus, onBlur }: FocusHandlers<E>) {
	const [focused, setFocused] = useState(false)
	const accent = useAccentColor()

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
	const focusStyle: ViewStyle | undefined = focused
		? { outlineWidth: 3, outlineColor: accent, outlineOffset: 4, transform: [{ scale: 1.05 }] }
		: undefined
	return { focused, focusProps, focusStyle }
}
