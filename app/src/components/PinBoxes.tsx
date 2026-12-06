import type * as React from 'react'
import { useEffect, useRef, useState } from 'react'
import { Animated, TextInput, View } from 'react-native'

import { Text } from '~/components/ui'
import { cn } from '~/lib/utils'

export const PIN_LENGTH = 4

type Props = {
	value: string
	onChange: (value: string) => void
	/** Called once all boxes are filled. */
	onComplete?: (pin: string) => void
	/** Names the field for screen readers (and tests). */
	label: string
	/** Change it (e.g. a counter) to shake the boxes after a wrong PIN. */
	shake?: number
	autoFocus?: boolean
	disabled?: boolean
}

/**
 * A 4-digit PIN as four boxes. One hidden input lies over the boxes and takes the typing, so the number
 * keypad, Backspace and paste work as in any field; the boxes only show how far you are.
 */
export function PinBoxes({ value, onChange, onComplete, label, shake, autoFocus, disabled }: Props) {
	const input = useRef<React.ElementRef<typeof TextInput>>(null)
	const [focused, setFocused] = useState(false)
	const offset = useRef(new Animated.Value(0)).current

	useEffect(() => {
		if (!shake) {
			return
		}
		Animated.sequence(
			[10, -10, 8, -8, 4, 0].map((toValue) => Animated.timing(offset, { toValue, duration: 50, useNativeDriver: false })),
		).start()
	}, [shake, offset])

	// Back in the boxes once a check (wrong PIN, saving) is over
	useEffect(() => {
		if (!disabled && autoFocus) {
			input.current?.focus()
		}
	}, [disabled, autoFocus])

	const change = (text: string) => {
		const digits = text.replace(/\D/g, '').slice(0, PIN_LENGTH)
		onChange(digits)
		if (digits.length === PIN_LENGTH) {
			onComplete?.(digits)
		}
	}

	return (
		// The shake moves the outer view; the layout lives on the inner one (class names don't reach Animated views)
		<Animated.View style={{ transform: [{ translateX: offset }] }}>
			<View className="relative flex-row justify-center gap-3">
				{Array.from({ length: PIN_LENGTH }, (_, index) => {
					const active = focused && (index === value.length || (index === PIN_LENGTH - 1 && value.length === PIN_LENGTH))
					return (
						<View
							key={index}
							className={cn('squircle h-16 w-14 items-center justify-center rounded-2xl border bg-background', active ? 'border-2 border-edge-brand' : 'border-edge')}
						>
							<Text size="2xl" className="font-bold">
								{index < value.length ? '•' : ''}
							</Text>
						</View>
					)
				})}
				<TextInput
					ref={input}
					value={value}
					onChangeText={change}
					onFocus={() => setFocused(true)}
					onBlur={() => setFocused(false)}
					aria-label={label}
					keyboardType="number-pad"
					inputMode="numeric"
					autoComplete="off"
					maxLength={PIN_LENGTH}
					autoFocus={autoFocus}
					editable={!disabled}
					caretHidden
					// Invisible but tappable over the boxes; the text itself never shows
					className="absolute inset-0 text-transparent opacity-0"
					style={{ color: 'transparent' }}
				/>
			</View>
		</Animated.View>
	)
}
