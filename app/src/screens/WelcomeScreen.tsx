import { X } from 'lucide-react-native'
import { useState } from 'react'
import { Platform, Pressable, ScrollView, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { errorMessage } from '~/api/fetcher'
import { authPinLogin, type DeviceUserDto, useAuthLogin } from '~/api/generated'
import { Avatar } from '~/components/Avatar'
import { CollageBackground, LoginFrame } from '~/components/CollageBackground'
import { LoginSheet } from '~/components/LoginSheet'
import { type PinResult, PinPad } from '~/components/PinPad'
import { TextLink } from '~/components/TextLink'
import { Button, Icon, Input, Text } from '~/components/ui'
import { confirm } from '~/lib/confirm'
import { deviceName, devicePlatform } from '~/lib/deviceName'
import { useLoginLift, useNoZoom, useSmallViewport } from '~/hooks/useLoginPage'
import { installId } from '~/lib/installId'
import { native, useServer } from '~/lib/server'
import { cn } from '~/lib/utils'
import { useAuthStore } from '~/stores/auth'
import { useTVBack } from '~/lib/useTVMenuKey'
import { FocusOverlay } from '~/components/ui/pressable'

/** Which sheet is open: someone's PIN, or the password form (with a name filled in, or empty for someone new). */
type Open = { pin: DeviceUserDto } | { password: string } | null

/**
 * The login page (spec 5.3): a comic collage, the headline, and everyone who has logged in on this device
 * as avatars. An avatar opens the PIN sheet (or the password form without a PIN); "Sign in" is the password
 * form for anyone else; "Edit" removes people from this device.
 */
export function WelcomeScreen() {
	const insets = useSafeAreaInsets()
	const deviceUsers = useAuthStore((state) => state.deviceUsers)
	const forgetUser = useAuthStore((state) => state.forgetUser)
	const picked = useAuthStore((state) => state.loginUsername)
	const changeServer = useAuthStore((state) => state.changeServer)
	// Apps on their first launch: no server yet, so "Get started" (asks for its address) instead of "Sign in"
	const noServer = useServer((state) => native && !state.url)
	// TV, back after leaving the app (or a new launch): whoever was on last is ready to pick
	const lastUserId = useAuthStore((state) => state.lastUserId)
	const pickingBackUp = Platform.isTV && deviceUsers.some((user) => user.id === lastUserId)
	const [open, setOpen] = useState<Open>(picked ? { password: picked } : null)
	const [editing, setEditing] = useState(false)
	// TV: Menu ends Edit (as Done does) instead of leaving the app
	useTVBack(editing, () => setEditing(false))

	useNoZoom()
	const smallViewport = useSmallViewport()
	const lift = useLoginLift()

	const tv = Platform.isTV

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
		<LoginFrame>
			<View className="flex-1 bg-background">
				<CollageBackground />
				<ScrollView
					contentContainerStyle={{
						flexGrow: 1,
						// TV: the page spreads over the whole screen (see below)
						justifyContent: Platform.isTV ? 'flex-start' : 'flex-end',
						paddingBottom: Math.max(insets.bottom, 12) + lift,
						// Safari's floating bottom bar mustn't cover Edit on first load (the collage still fills the screen)
						...smallViewport,
					}}
				>
					{/* Hidden while a sheet is open: the glass shows only the collage, not a red smear of the pill */}
					{/* TV: no card, centred over the whole height: the words at the top, the people in the middle, the buttons at the foot */}
					{/* TV: left out while a sheet is open, so the remote can't land on it behind the sheet */}
					{(!tv || !open) && <View className={cn('w-full gap-6 self-center', tv ? 'flex-1 justify-between px-16 py-16' : 'max-w-md px-6')} style={{ opacity: open ? 0 : 1 }}>
						<View className="gap-2">
							<Text className={cn('text-center text-2xl font-extrabold tablet:text-3xl', tv && 'text-4xl tablet:text-4xl')}>
								{pickingBackUp ? 'Picking back up?' : 'Your comics, at your fingertips'}
							</Text>
							<Text className="text-center text-foreground-muted">{pickingBackUp ? 'Pick yourself to carry on.' : 'Your own comic server, wherever you read.'}</Text>
						</View>

						{deviceUsers.length > 0 && (
							<View className="flex-row flex-wrap justify-center gap-5">
								{deviceUsers.map((user) => (
									<Pressable
										key={user.id}
										onPress={() => pick(user)}
										// TV: the remote starts on whoever was on last
										hasTVPreferredFocus={pickingBackUp && user.id === lastUserId}
										className="w-16 items-center gap-1.5 web:hover:opacity-80"
										role="button"
										aria-label={editing ? `Remove ${user.username}` : (user.username ?? '')}
									>
										{({ focused }) => (
											<>
												{/* TV: the avatar the remote is on grows and lights up */}
												<View className="rounded-full p-0.5" style={focused ? { transform: [{ scale: 1.12 }] } : undefined}>
													<Avatar user={user} size={52} />
													{focused && <FocusOverlay className="inset-0.5 rounded-full" />}
													{editing && (
														<View className="absolute -right-1 -top-1 h-6 w-6 items-center justify-center rounded-full bg-fill-danger">
															<Icon as={X} size={14} className="text-white" />
														</View>
													)}
												</View>
												<Text size="sm" className={cn('text-center font-medium', focused && 'font-bold')} numberOfLines={1}>
													{user.username}
												</Text>
											</>
										)}
									</Pressable>
								))}
							</View>
						)}

						<View className="items-center gap-1">
							{noServer ? (
								<Button variant="brand" className={cn('h-12 rounded-full', tv ? 'w-96' : 'w-full')} onPress={changeServer} hasTVPreferredFocus>
									<Text>Get started</Text>
								</Button>
							) : (
								!editing && (
									<Button variant="brand" className={cn('h-12 rounded-full', tv ? 'w-96' : 'w-full')} onPress={() => setOpen({ password: '' })}>
										<Text>Sign in</Text>
									</Button>
								)
							)}
							{deviceUsers.length > 0 && (
								<TextLink label={editing ? 'Done' : 'Edit'} onPress={() => setEditing(!editing)} className="px-3 py-1.5" />
							)}
							{/* Apps: the server is set on the first page; this goes back to it */}
							{native && !noServer && !editing && (
								<TextLink label="Change server" muted onPress={changeServer} className="px-3 py-1.5" />
							)}
						</View>
					</View>}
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
		</LoginFrame>
	)
}

/** Avatar, four dots (shaking on a wrong PIN), a fixed-height message line, the keypad and "Use password". */
function PinPanel({ user, onUsePassword }: { user: DeviceUserDto; onUsePassword: () => void }) {
	const signedIn = useAuthStore((state) => state.signedIn)
	const loadDeviceUsers = useAuthStore((state) => state.loadDeviceUsers)
	const [message, setMessage] = useState<string>()

	const check = async (pin: string): Promise<PinResult> => {
		setMessage(undefined)
		try {
			const response = await authPinLogin({ installId: installId(), userId: user.id!, pin, platform: devicePlatform() })
			signedIn(response.user!)
			return 'done'
		} catch (e) {
			setMessage(errorMessage(e))
			// The 5th wrong PIN blocked it here: this person needs the password now
			await loadDeviceUsers()
			if (!useAuthStore.getState().deviceUsers.some((item) => item.id === user.id && item.hasPin)) {
				onUsePassword()
			}
			return 'wrong'
		}
	}

	return (
		<PinPad
			prompt="Enter your PIN"
			message={message}
			onComplete={check}
			header={<Avatar user={user} size={48} />}
			footer={
				<TextLink label="Use password" onPress={onUsePassword} className="min-h-10 justify-center px-2" />
			}
		/>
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
			login.mutate({ data: { username, password, deviceName: deviceName(), platform: devicePlatform(), installId: installId() } })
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
