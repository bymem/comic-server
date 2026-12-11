import * as React from 'react'
import { Platform, PlatformColor, TextInput, type TextInputProps } from 'react-native'

import { cn } from '~/lib/utils'

type RawInputProps = {
	isInvalid?: boolean
} & TextInputProps

const RawInput = React.forwardRef<React.ElementRef<typeof TextInput>, RawInputProps>(
	({ className, placeholderClassName, isInvalid, ...props }, ref) => {
		// TV: tvOS's own text field (its look, focus effect and full-screen keyboard); our phone styling fought it.
		// Only a height of our own: without one the field is a single line of text high. No autoFocus: it opens the
		// full-screen keyboard at once and leaves the field half-selected, so the remote's highlight never lands on it
		if (Platform.isTV) {
			// The phones' text size (the keyboard screen copies it). The system's text colour, which tvOS adapts to the
			// field's look; React Native's own is a fixed black
			return (
				<TextInput
					ref={ref}
					className={cn('h-14 w-full text-lg', className)}
					{...props}
					style={[{ color: PlatformColor('label') }, props.style]}
					autoFocus={false}
				/>
			)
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
