import * as React from 'react'
import { Platform, PlatformColor, TextInput, type TextInputProps } from 'react-native'

import { cn } from '~/lib/utils'

// TV fields: the system's text colour, which tvOS adapts to the field (light on dark, dark on the highlighted white
// field); React Native's own is a fixed black. Only made on TV: PlatformColor doesn't exist on the web, and
// calling it there stops the whole app from loading
const tvFieldStyle = Platform.isTV ? ({ height: 56, width: '100%', color: PlatformColor('label') } as const) : undefined

type RawInputProps = {
	isInvalid?: boolean
} & TextInputProps

const RawInput = React.forwardRef<React.ElementRef<typeof TextInput>, RawInputProps>(
	({ className, placeholderClassName, isInvalid, ...props }, ref) => {
		// TV: tvOS's own text field (its look, focus effect and full-screen keyboard), with only a plain height, width and colour.
		// No classes and no text styling: NativeWind's text settings are copied by the keyboard screen, which then sets
		// the text too high and in the wrong size. tvOS picks the text size itself. No autoFocus: it opens
		// the keyboard at once and leaves the field half-selected, so the remote's highlight never lands on it
		if (Platform.isTV) {
			return <TextInput ref={ref} {...props} style={tvFieldStyle} autoFocus={false} />
		}
		return (
			<TextInput
				ref={ref}
				className={cn(
					'min-w-0 font-sans native:h-14 native:text-lg native:leading-[1.25] squircle h-10 desktop:h-8 border-edge px-3 desktop:px-2.5 text-base file:font-medium lg:text-sm rounded-2xl desktop:rounded-md border border-transparent bg-background-surface text-foreground file:border-0 file:bg-transparent',
					props.editable === false && 'opacity-50',
					{ 'border-edge-danger': isInvalid },
					className,
				)}
				placeholderClassName={cn(
					'text-foreground-muted',
					{ 'text-fill-danger': isInvalid },
					placeholderClassName,
				)}
				{...props}
			/>
		)
	},
)
RawInput.displayName = 'RawInput'

export { RawInput }
