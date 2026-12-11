import * as React from 'react'
import { Platform, TextInput, type TextInputProps, View } from 'react-native'

import { Text } from './text'
import { RawInput } from './raw-input'

export type InputProps = {
	label?: string
	errorMessage?: string
} & TextInputProps

const Input = React.forwardRef<React.ElementRef<typeof TextInput>, InputProps>(
	({ label, errorMessage, ...props }, ref) => {
		return (
			<View className="gap-1.5 w-full desktop:gap-1">
				{label && <FieldLabel>{label}</FieldLabel>}
				{/* The visible label names the field for screen readers too */}
				{/* TV: the label as the placeholder too; tvOS's full-screen keyboard shows only that, not our label */}
				<RawInput aria-label={label} {...props} placeholder={Platform.isTV && label ? label : props.placeholder} isInvalid={!!errorMessage} ref={ref} />
				{errorMessage && <Text className="text-sm text-fill-danger">{errorMessage}</Text>}
			</View>
		)
	},
)
Input.displayName = 'Input'

/** The label above a form field; also for fields that aren't text inputs (pickers, segmented controls). */
function FieldLabel({ children }: { children: React.ReactNode }) {
	return <Text className="text-base font-medium text-foreground-muted desktop:text-sm">{children}</Text>
}

export { FieldLabel, Input }
