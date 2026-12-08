import * as Haptics from 'expo-haptics'
import { Image } from 'expo-image'
import { LinearGradient } from 'expo-linear-gradient'
import { X } from 'lucide-react-native'
import { useEffect, useRef, useState } from 'react'
import { Animated, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { errorMessage } from '~/api/fetcher'
import { authPinLogin, type DeviceUserDto, useAuthLogin } from '~/api/generated'
import { Avatar } from '~/components/Avatar'
import { LoginSheet } from '~/components/LoginSheet'
import { NumericKeypad } from '~/components/NumericKeypad'
import { usePageBackground } from '~/components/PageChrome'
import { PIN_LENGTH } from '~/components/PinBoxes'
import { Button, Icon, Input, Text } from '~/components/ui'
import { confirm } from '~/lib/confirm'
import { webDeviceName } from '~/lib/deviceName'
import { installId } from '~/lib/installId'
import { cn } from '~/lib/utils'
import { useAuthStore } from '~/stores/auth'

// Invented covers: never real covers from the server, they'd show what's on it to anyone who opens the page
const collage = require('../../assets/login-collage.jpg')
// Web has no native animation driver
const native = Platform.OS !== 'web'

/** Which sheet is open: someone's PIN, or the password form (with a name filled in, or empty for someone new). */
type Open = { pin: DeviceUserDto } | { password: string } | null

/**
 * The login page (spec 5.3): a comic collage, the headline, and everyone who has logged in on this device
 * as avatars. An avatar opens the PIN sheet (or the password form without a PIN); "Sign in" is the password
 * form for anyone else; "Edit" removes people from this device.
 */
export function WelcomeScreen() {
	const insets = useSafeAreaInsets()
	const background = usePageBackground()
	const deviceUsers = useAuthStore((state) => state.deviceUsers)
	const forgetUser = useAuthStore((state) => state.forgetUser)
	const picked = useAuthStore((state) => state.loginUsername)
	const [open, setOpen] = useState<Open>(picked ? { password: picked } : null)
	const [editing, setEditing] = useState(false)

	// No zooming on the login page (Safari zooms into fields and on taps); back to normal once signed in
	useEffect(() => {
		if (Platform.OS !== 'web') {
			return
		}
		const meta = document.querySelector('meta[name="viewport"]')
		const before = meta?.getAttribute('content')
		meta?.setAttribute('content', `${before ?? 'width=device-width, initial-scale=1'}, maximum-scale=1, user-scalable=no`)
		return () => {
			if (before != null) {
				meta?.setAttribute('content', before)
			}
		}
	}, [])

	const pick = async (user: DeviceUserDto) => {
		if (editing) {
			if (await confirm(`Remove ${user.username} from this device?`, 'They will need their password to log in here again.', 'Remove')) {
				await forgetUser(user.id!)
			}
			return
		}
		setOpen(user.hasPin ? { pin: user } : { password: user.username ?? '' })
	}

	return (
		<View className="flex-1 bg-background">
			<Image source={collage} contentFit="cover" style={StyleSheet.absoluteFill} />
			{/* The collage fades towards the bottom, where the text sits, but never to solid: it still shows behind the buttons */}
			<LinearGradient colors={[`${background}00`, `${background}99`, `${background}cc`]} locations={[0.2, 0.55, 1]} style={StyleSheet.absoluteFill} />
			<ScrollView
				contentContainerStyle={{
					flexGrow: 1,
					justifyContent: 'flex-end',
					paddingBottom: Math.max(insets.bottom, 12),
					// Web: only the height left with the browser's bars showing, so Safari's floating bottom bar
					// doesn't cover Edit on first load (the collage behind still fills the whole screen)
					...(Platform.OS === 'web' && { flexGrow: 0, minHeight: '100svh' as unknown as number }),
				}}
			>
				<View className="w-full max-w-md gap-6 self-center px-6">
					<View className="gap-2">
						<Text className="text-center text-2xl font-extrabold tablet:text-3xl">Your comics, at your fingertips</Text>
						<Text className="text-center text-foreground-muted">Your own comic server, wherever you read.</Text>
					</View>

					{deviceUsers.length > 0 && (
						<View className="flex-row flex-wrap justify-center gap-5">
							{deviceUsers.map((user) => (
								<Pressable
									key={user.id}
									onPress={() => pick(user)}
									className="w-16 items-center gap-1.5 web:hover:opacity-80"
									role="button"
									aria-label={editing ? `Remove ${user.username}` : (user.username ?? '')}
								>
									<View>
										<Avatar user={user} size={52} />
										{editing && (
											<View className="absolute -right-1 -top-1 h-6 w-6 items-center justify-center rounded-full bg-fill-danger">
												<Icon as={X} size={14} className="text-white" />
											</View>
										)}
									</View>
									<Text size="sm" className="text-center font-medium" numberOfLines={1}>
										{user.username}
									</Text>
								</Pressable>
							))}
						</View>
					)}

					<View className="items-center gap-1">
						{!editing && (
							<Button variant="brand" className="h-12 w-full rounded-full" onPress={() => setOpen({ password: '' })}>
								<Text>Sign in</Text>
							</Button>
						)}
						{deviceUsers.length > 0 && (
							<Pressable onPress={() => setEditing(!editing)} role="button" className="px-3 py-1.5">
								<Text size="sm" className="font-semibold text-foreground-brand">
									{editing ? 'Done' : 'Edit'}
								</Text>
							</Pressable>
						)}
					</View>
				</View>
			</ScrollView>

			{open && 'pin' in open && (
				<LoginSheet heading={open.pin.username ?? ''} onClose={() => setOpen(null)}>
					<PinPanel user={open.pin} onUsePassword={() => setOpen({ password: open.pin.username ?? '' })} />
				</LoginSheet>
			)}
			{open && 'password' in open && (
				<LoginSheet heading="Sign in" onClose={() => setOpen(null)}>
					<PasswordPanel username={open.password} />
				</LoginSheet>
			)}
		</View>
	)
}

/** Avatar, four dots (shaking on a wrong PIN), a fixed-height message line, the keypad and "Use password". */
function PinPanel({ user, onUsePassword }: { user: DeviceUserDto; onUsePassword: () => void }) {
	const signedIn = useAuthStore((state) => state.signedIn)
	const loadDeviceUsers = useAuthStore((state) => state.loadDeviceUsers)
	const [pin, setPin] = useState('')
	const [message, setMessage] = useState<string>()
	const [checking, setChecking] = useState(false)
	const shake = useRef(new Animated.Value(0)).current

	const press = async (digit: string) => {
		if (checking || pin.length >= PIN_LENGTH) {
			return
		}
		const next = pin + digit
		setPin(next)
		setMessage(undefined)
		if (next.length < PIN_LENGTH) {
			return
		}
		setChecking(true)
		try {
			const response = await authPinLogin({ installId: installId(), userId: user.id!, pin: next, platform: 'Web' })
			signedIn(response.user!)
			return
		} catch (e) {
			setMessage(errorMessage(e))
			if (native) {
				Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error)
			}
			Animated.sequence([10, -10, 8, -8, 4, 0].map((toValue) => Animated.timing(shake, { toValue, duration: 50, useNativeDriver: native }))).start()
			// The 5th wrong PIN blocked it here: this person needs the password now
			await loadDeviceUsers()
			if (!useAuthStore.getState().deviceUsers.some((item) => item.id === user.id && item.hasPin)) {
				onUsePassword()
			}
		}
		setPin('')
		setChecking(false)
	}
	const erase = () => setPin((current) => current.slice(0, -1))

	// The keyboard types too (desktop, iPad); the latest handlers through a ref, so the listener is added once
	const handlers = useRef({ press, erase })
	handlers.current = { press, erase }
	useEffect(() => {
		if (Platform.OS !== 'web') {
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
				<Avatar user={user} size={48} />
				<Text>Enter your PIN</Text>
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
				<Text size="sm" className={cn('min-h-5 text-center', message ? 'text-fill-danger' : 'text-foreground-muted')} aria-live="polite">
					{checking ? 'Checking…' : (message ?? '')}
				</Text>
			</View>
			<NumericKeypad onPress={press} onDelete={erase} canDelete={pin.length > 0} disabled={checking} />
			<Pressable onPress={onUsePassword} role="button" className="min-h-10 justify-center px-2">
				<Text size="sm" className="font-semibold text-foreground-brand">
					Use password
				</Text>
			</Pressable>
		</View>
	)
}

/** Username and password; a name is filled in when someone picked themselves. */
function PasswordPanel({ username: initial }: { username: string }) {
	const signedIn = useAuthStore((state) => state.signedIn)
	const [username, setUsername] = useState(initial)
	const [password, setPassword] = useState('')
	const login = useAuthLogin({
		mutation: { onSuccess: (response) => response.user && signedIn(response.user, { passwordLogin: true }) },
	})

	const submit = () => {
		if (username && password && !login.isPending) {
			login.mutate({ data: { username, password, deviceName: webDeviceName(), platform: 'Web', installId: installId() } })
		}
	}

	return (
		<View className="gap-3 pt-1">
			<Input
				label="Username"
				value={username}
				onChangeText={setUsername}
				autoCapitalize="none"
				autoCorrect={false}
				autoComplete="username"
				autoFocus={!initial}
				returnKeyType="next"
			/>
			<Input label="Password" value={password} onChangeText={setPassword} secureTextEntry autoComplete="current-password" autoFocus={!!initial} onSubmitEditing={submit} />
			{login.isError && <Text className="text-fill-danger">{errorMessage(login.error)}</Text>}
			<Button variant="brand" className="h-12 rounded-full" onPress={submit} disabled={!username || !password || login.isPending}>
				<Text>{login.isPending ? 'Signing in…' : 'Sign in'}</Text>
			</Button>
		</View>
	)
}
