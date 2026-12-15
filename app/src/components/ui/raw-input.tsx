import * as React from 'react'
import { TextInput, type TextInputProps } from 'react-native'

import { cn } from '~/lib/utils'

type RawInputProps = {
	isInvalid?: boolean
} & TextInputProps

// The TV's field is raw-input.tv.tsx
const RawInput = React.forwardRef<React.ElementRef<typeof TextInput>, RawInputProps>(
	({ className, placeholderClassName, isInvalid, ...props }, ref) => {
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
