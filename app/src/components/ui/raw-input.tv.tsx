import * as React from 'react'
import { PlatformColor, TextInput, type TextInputProps } from 'react-native'

// The system's text colour, which tvOS adapts to the field (light on dark, dark on the highlighted white field);
// React Native's own is a fixed black
const fieldStyle = { height: 56, width: '100%', color: PlatformColor('label') } as const

type RawInputProps = {
	isInvalid?: boolean
} & TextInputProps

/**
 * TV (raw-input.tsx elsewhere): tvOS's own text field (its look, focus effect and full-screen keyboard), with only a
 * plain height, width and colour. No classes and no text styling: NativeWind's text settings are copied by the keyboard
 * screen, which then sets the text too high and in the wrong size. tvOS picks the text size itself. No autoFocus: it
 * opens the keyboard at once and leaves the field half-selected, so the remote's highlight never lands on it.
 */
const RawInput = React.forwardRef<React.ElementRef<typeof TextInput>, RawInputProps>(
	// eslint-disable-next-line @typescript-eslint/no-unused-vars
	({ className, placeholderClassName, isInvalid, ...props }, ref) => <TextInput ref={ref} {...props} style={fieldStyle} autoFocus={false} />,
)
RawInput.displayName = 'RawInput'

export { RawInput }
