import * as Haptics from 'expo-haptics'
import { type ReactNode, useContext, useEffect, useRef, useState } from 'react'
import { Animated, Platform, View } from 'react-native'

import { SheetBackContext } from '~/components/LoginSheet'
import { NumericKeypad } from '~/components/NumericKeypad'
import { Text } from '~/components/ui'
import { cn } from '~/lib/utils'

const native = Platform.OS !== 'web'

export const PIN_LENGTH = 4

/** What happens after the last digit: done (leave it), start over quietly, or wrong (shake, then start over). */
export type PinResult = 'done' | 'next' | 'wrong'

type Props = {
	/** Above the dots, e.g. "Enter your PIN". */
	prompt: string
	/** The fixed line under the dots: an error, or a hint. */
	message?: string
	/** Called with the full PIN; the pad shows "Checking…" until it resolves. */
	onComplete: (pin: string) => Promise<PinResult> | PinResult
	/** Shown above the prompt (the avatar on the login sheet). */
	header?: ReactNode
	/** Under the keypad (Use password, Cancel). */
	footer?: ReactNode
}

/** Four dots and the round keypad: the login sheet's PIN entry, also for choosing a PIN. The keyboard types too on the web. */
export function PinPad({ prompt, message, onComplete, header, footer }: Props) {
	const [pin, setPin] = useState('')
	const [checking, setChecking] = useState(false)
	const shake = useRef(new Animated.Value(0)).current

	const press = async (digit: string) => {
		if (checking || pin.length >= PIN_LENGTH) {
			return
		}
		const next = pin + digit
		setPin(next)
		if (next.length < PIN_LENGTH) {
			return
		}
		setChecking(true)
		const result = await onComplete(next)
		if (result === 'done') {
			return
		}
		if (result === 'wrong') {
			// TV has no vibration
			if (native && !Platform.isTV) {
				Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error)
			}
			Animated.sequence([10, -10, 8, -8, 4, 0].map((toValue) => Animated.timing(shake, { toValue, duration: 50, useNativeDriver: native }))).start()
		}
		setPin('')
		setChecking(false)
	}
	const erase = () => setPin((current) => current.slice(0, -1))

	// The latest handlers through a ref, so the keyboard listener is added once
	const handlers = useRef({ press, erase, typed: pin.length > 0 })
	handlers.current = { press, erase, typed: pin.length > 0 }

	// In the login sheet, back (the TV remote's Menu) first removes the last digit; with none typed it closes the sheet
	const back = useContext(SheetBackContext)
	useEffect(() => {
		if (!back) {
			return
		}
		back.current = () => {
			if (!handlers.current.typed) {
				return false
			}
			handlers.current.erase()
			return true
		}
		return () => {
			back.current = null
		}
	}, [back])
	useEffect(() => {
		if (native) {
			return
		}
		const onKey = (event: KeyboardEvent) => {
			if (event.repeat) {
				return
			}
			if (/^\d$/.test(event.key)) {
				handlers.current.press(event.key)
			} else if (event.key === 'Backspace') {
				handlers.current.erase()
			}
		}
		window.addEventListener('keydown', onKey)
		return () => window.removeEventListener('keydown', onKey)
	}, [])

	return (
		<View className="items-center gap-3 pt-1">
			<View className="items-center gap-2">
				{header}
				<Text>{prompt}</Text>
				<Animated.View
					style={{ flexDirection: 'row', gap: 20, paddingVertical: 4, transform: [{ translateX: shake }] }}
					role="img"
					aria-label={`${pin.length} of ${PIN_LENGTH} digits entered`}
				>
					{Array.from({ length: PIN_LENGTH }, (_, index) => (
						<View key={index} className={cn('h-3 w-3 rounded-full border border-foreground', index < pin.length && 'bg-foreground')} />
					))}
				</Animated.View>
				{/* Fixed height, so a message doesn't push the keypad */}
				<Text size="sm" className={cn('min-h-5 text-center', message && !checking ? 'text-fill-danger' : 'text-foreground-muted')} aria-live="polite">
					{checking ? 'Checking…' : (message ?? '')}
				</Text>
			</View>
			<NumericKeypad onPress={press} onDelete={erase} canDelete={pin.length > 0} disabled={checking} />
			{footer}
		</View>
	)
}
