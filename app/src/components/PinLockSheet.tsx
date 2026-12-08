import * as Haptics from 'expo-haptics'
import { useEffect, useRef, useState } from 'react'
import { Animated, Modal, PanResponder, Platform, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import type { DeviceUserDto } from '~/api/generated'
import { Avatar } from '~/components/Avatar'
import { Frosted } from '~/components/Frosted'
import { PIN_LENGTH } from '~/components/PinBoxes'
import { Text } from '~/components/ui'
import { cn } from '~/lib/utils'

/** The keypad's keys: digit and the letters under it, as on a phone's passcode screen. */
const keys: [string, string][] = [
	['1', ''],
	['2', 'ABC'],
	['3', 'DEF'],
	['4', 'GHI'],
	['5', 'JKL'],
	['6', 'MNO'],
	['7', 'PQRS'],
	['8', 'TUV'],
	['9', 'WXYZ'],
]
const keySize = 78
// Web has no native animation driver
const native = Platform.OS !== 'web'

type Props = {
	user: DeviceUserDto
	/** Tries the PIN: null when it worked (the app moves on), else the error to show. */
	onSubmit: (pin: string) => Promise<string | null>
	onUsePassword: () => void
	onClose: () => void
}

/**
 * PIN login like a phone's lock screen: slides up over the page, blurred behind, with four dots and a
 * round number keypad. The last digit signs in; a wrong PIN shakes the dots. Cancel, Escape or a swipe
 * down slides it away. On the web the keyboard's digits and Backspace work too.
 */
export function PinLockSheet({ user, onSubmit, onUsePassword, onClose }: Props) {
	const { height } = useWindowDimensions()
	const insets = useSafeAreaInsets()
	const slide = useRef(new Animated.Value(height)).current
	const fade = useRef(new Animated.Value(0)).current
	const shake = useRef(new Animated.Value(0)).current
	const [pin, setPin] = useState('')
	const [error, setError] = useState<string>()
	const [busy, setBusy] = useState(false)

	useEffect(() => {
		Animated.parallel([
			Animated.spring(slide, { toValue: 0, damping: 22, stiffness: 180, useNativeDriver: native }),
			Animated.timing(fade, { toValue: 1, duration: 250, useNativeDriver: native }),
		]).start()
	}, [slide, fade])

	const close = () =>
		Animated.parallel([
			Animated.timing(slide, { toValue: height, duration: 250, useNativeDriver: native }),
			Animated.timing(fade, { toValue: 0, duration: 250, useNativeDriver: native }),
		]).start(() => onClose())

	const press = async (digit: string) => {
		if (busy || pin.length >= PIN_LENGTH) {
			return
		}
		const next = pin + digit
		setPin(next)
		setError(undefined)
		if (next.length < PIN_LENGTH) {
			return
		}
		setBusy(true)
		const failed = await onSubmit(next)
		if (failed) {
			if (native) {
				Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error)
			}
			Animated.sequence([14, -14, 10, -10, 5, 0].map((toValue) => Animated.timing(shake, { toValue, duration: 55, useNativeDriver: native }))).start(() => setPin(''))
			setError(failed)
		}
		setBusy(false)
	}
	const erase = () => setPin((current) => current.slice(0, -1))

	// Web: the keyboard types too (latest handlers through a ref, so the listener is added once)
	const handlers = useRef({ press, erase, close })
	handlers.current = { press, erase, close }
	useEffect(() => {
		if (Platform.OS !== 'web') {
			return
		}
		const onKey = (event: KeyboardEvent) => {
			if (/^\d$/.test(event.key)) {
				handlers.current.press(event.key)
			} else if (event.key === 'Backspace') {
				handlers.current.erase()
			} else if (event.key === 'Escape') {
				handlers.current.close()
			}
		}
		window.addEventListener('keydown', onKey)
		return () => window.removeEventListener('keydown', onKey)
	}, [])

	// Swipe down to close: the sheet follows the finger and slides away past a third of the way, or on a flick
	const pan = useRef(
		PanResponder.create({
			onMoveShouldSetPanResponder: (_, gesture) => gesture.dy > 10 && Math.abs(gesture.dy) > Math.abs(gesture.dx),
			onPanResponderMove: (_, gesture) => slide.setValue(Math.max(0, gesture.dy)),
			onPanResponderRelease: (_, gesture) => {
				if (gesture.dy > height / 3 || gesture.vy > 1) {
					handlers.current.close()
				} else {
					Animated.spring(slide, { toValue: 0, damping: 22, stiffness: 180, useNativeDriver: native }).start()
				}
			},
		}),
	).current

	return (
		<Modal transparent visible onRequestClose={close}>
			{/* React Native's Animated views don't take classes: plain styles on them, classes inside */}
			<Animated.View style={[StyleSheet.absoluteFill, { opacity: fade }]}>
				<Frosted intensity={60} opacity={0.55} style={StyleSheet.absoluteFill} />
			</Animated.View>
			<Animated.View
				{...pan.panHandlers}
				role="dialog"
				aria-label={`Enter PIN for ${user.username}`}
				style={[
					StyleSheet.absoluteFill,
					{ alignItems: 'center', justifyContent: 'space-between', transform: [{ translateY: slide }], paddingTop: insets.top + 48, paddingBottom: Math.max(insets.bottom, 16) + 16 },
				]}
			>
				<View className="items-center gap-3">
					<Avatar user={user} size={56} />
					<Text className="text-lg font-semibold">Enter PIN</Text>
					<Text className="-mt-2 text-foreground-muted">{user.username}</Text>
					<Animated.View
						style={{ flexDirection: 'row', gap: 20, paddingTop: 12, transform: [{ translateX: shake }] }}
						role="progressbar"
						aria-label={`${pin.length} of ${PIN_LENGTH} digits entered`}
					>
						{Array.from({ length: PIN_LENGTH }, (_, index) => (
							<View key={index} className={cn('h-3.5 w-3.5 rounded-full border-2 border-foreground', index < pin.length && 'bg-foreground')} />
						))}
					</Animated.View>
					<Text className="min-h-5 text-center text-fill-danger">{error ?? ''}</Text>
				</View>

				<View className="gap-4">
					{[0, 3, 6].map((start) => (
						<View key={start} className="flex-row gap-6">
							{keys.slice(start, start + 3).map(([digit, letters]) => (
								<Key key={digit} digit={digit} letters={letters} onPress={() => press(digit)} />
							))}
						</View>
					))}
					<View className="flex-row items-center gap-6">
						<TextKey label="Use password" onPress={onUsePassword} />
						<Key digit="0" letters="" onPress={() => press('0')} />
						<TextKey label={pin.length > 0 ? 'Delete' : 'Cancel'} onPress={pin.length > 0 ? erase : close} />
					</View>
				</View>
			</Animated.View>
		</Modal>
	)
}

/**
 * A round key: the digit big, its letters small. A tint instead of the frosted circle: a blur inside
 * the sheet's blur draws square corners in Chromium.
 */
function Key({ digit, letters, onPress }: { digit: string; letters: string; onPress: () => void }) {
	return (
		<Pressable
			onPress={onPress}
			role="button"
			aria-label={digit}
			className="items-center justify-center rounded-full bg-black/10 active:bg-black/30 web:hover:bg-black/20 dark:bg-white/15 dark:active:bg-white/40 dark:web:hover:bg-white/25"
			style={{ width: keySize, height: keySize }}
		>
			<Text className="font-normal" style={{ fontSize: 32, lineHeight: 36 }}>
				{digit}
			</Text>
			{!!letters && <Text className="text-[10px] font-semibold tracking-widest">{letters}</Text>}
		</Pressable>
	)
}

/** A text key in the bottom row ("Use password", "Cancel"), the size of a round key. */
function TextKey({ label, onPress }: { label: string; onPress: () => void }) {
	return (
		<Pressable onPress={onPress} role="button" className="items-center justify-center" style={{ width: keySize, height: keySize }}>
			<Text size="sm" className="text-center font-medium">
				{label}
			</Text>
		</Pressable>
	)
}
