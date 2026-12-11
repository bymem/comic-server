import * as React from 'react'
import { Platform, TextInput, type TextInputProps } from 'react-native'

import { useTVFocus } from '~/lib/tvFocus'
import { cn } from '~/lib/utils'

type RawInputProps = {
	isInvalid?: boolean
} & TextInputProps

const RawInput = React.forwardRef<React.ElementRef<typeof TextInput>, RawInputProps>(
	({ className, placeholderClassName, isInvalid, onFocus, onBlur, ...props }, ref) => {
		// TV: the border in the accent colour while the remote is on the field
		const { focused, focusProps } = useTVFocus({ onFocus, onBlur })
		return (
			<TextInput
				ref={ref}
				className={cn(
					'min-w-0 font-sans native:h-14 native:text-lg squircle h-10 desktop:h-8 border-edge px-3 desktop:px-2.5 text-base file:font-medium lg:text-sm rounded-2xl desktop:rounded-md border border-transparent bg-background-surface text-foreground file:border-0 file:bg-transparent',
					// TV: no line height of our own; tvOS's full-screen keyboard copies it into its box and the text sits too high
					!Platform.isTV && 'native:leading-[1.25]',
					props.editable === false && 'opacity-50',
					{ 'border-edge-danger': isInvalid },
					focused && 'border-2 border-fill-brand',
					className,
				)}
				placeholderClassName={cn(
					'text-foreground-muted',
					{ 'text-fill-danger': isInvalid },
					placeholderClassName,
				)}
				onFocus={onFocus}
				onBlur={onBlur}
				{...focusProps}
				{...props}
			/>
		)
	},
)
RawInput.displayName = 'RawInput'

export { RawInput }
