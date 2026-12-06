import { X } from 'lucide-react-native'
import { useState } from 'react'
import { Pressable, View } from 'react-native'

import { errorMessage } from '~/api/fetcher'
import { authPinLogin, type DeviceUserDto } from '~/api/generated'
import { AuthLayout } from '~/components/AuthLayout'
import { Avatar } from '~/components/Avatar'
import { Button, Icon, RawInput, Text } from '~/components/ui'
import { confirm } from '~/lib/confirm'
import { installId } from '~/lib/installId'
import { useAuthStore } from '~/stores/auth'

/**
 * "Who's reading?" (spec 5.3): everyone who logged in on this device with their password. Tap yourself
 * and enter your PIN (or your password without one); "Add user" for someone new; "Edit" to remove people.
 */
export default function WhoScreen() {
	const deviceUsers = useAuthStore((state) => state.deviceUsers)
	const showLogin = useAuthStore((state) => state.showLogin)
	const forgetUser = useAuthStore((state) => state.forgetUser)
	const [chosen, setChosen] = useState<DeviceUserDto>()
	const [editing, setEditing] = useState(false)

	if (chosen) {
		return <PinEntry user={chosen} onBack={() => setChosen(undefined)} />
	}

	const pick = (user: DeviceUserDto) => {
		if (user.hasPin) {
			setChosen(user)
		} else {
			showLogin(user.username ?? undefined)
		}
	}

	const remove = async (user: DeviceUserDto) => {
		if (await confirm(`Remove ${user.username} from this device?`, 'They will need their password to log in here again.', 'Remove')) {
			await forgetUser(user.id!)
		}
	}

	return (
		<AuthLayout title="Who's reading?">
			<View className="flex-row flex-wrap justify-center gap-6 py-2">
				{deviceUsers.map((user) => (
					<View key={user.id} className="w-24 items-center">
						<Pressable
							onPress={() => (editing ? remove(user) : pick(user))}
							className="items-center gap-2"
							role="button"
							aria-label={editing ? `Remove ${user.username}` : (user.username ?? '')}
						>
							<View>
								<Avatar user={user} size={80} />
								{editing && (
									<View className="absolute -right-1 -top-1 h-7 w-7 items-center justify-center rounded-full bg-fill-danger">
										<Icon as={X} size={16} className="text-white" />
									</View>
								)}
							</View>
							<Text className="text-center font-medium" numberOfLines={1}>
								{user.username}
							</Text>
						</Pressable>
					</View>
				))}
			</View>
			{!editing && (
				<Button variant="outline" onPress={() => showLogin()}>
					<Text>Add user</Text>
				</Button>
			)}
			<Button variant="ghost" onPress={() => setEditing(!editing)}>
				<Text className="text-foreground-brand">{editing ? 'Done' : 'Edit'}</Text>
			</Button>
		</AuthLayout>
	)
}

function PinEntry({ user, onBack }: { user: DeviceUserDto; onBack: () => void }) {
	const signedIn = useAuthStore((state) => state.signedIn)
	const loadDeviceUsers = useAuthStore((state) => state.loadDeviceUsers)
	const showLogin = useAuthStore((state) => state.showLogin)
	const [pin, setPin] = useState('')
	const [error, setError] = useState<string>()
	const [busy, setBusy] = useState(false)

	const submit = async () => {
		if (pin.length < 4 || busy) {
			return
		}
		setBusy(true)
		setError(undefined)
		try {
			const response = await authPinLogin({ installId: installId(), userId: user.id!, pin, platform: 'Web' })
			signedIn(response.user!)
		} catch (e) {
			setPin('')
			setError(errorMessage(e))
			// The 5th wrong PIN blocked it here: this person needs the password now
			await loadDeviceUsers()
			if (!useAuthStore.getState().deviceUsers.some((item) => item.id === user.id && item.hasPin)) {
				showLogin(user.username ?? undefined)
			}
		} finally {
			setBusy(false)
		}
	}

	return (
		<AuthLayout title={user.username ?? ''}>
			<View className="items-center">
				<Avatar user={user} size={80} />
			</View>
			<RawInput
				value={pin}
				onChangeText={(text) => setPin(text.replace(/\D/g, '').slice(0, 6))}
				onSubmitEditing={submit}
				secureTextEntry
				keyboardType="number-pad"
				inputMode="numeric"
				autoComplete="off"
				maxLength={6}
				autoFocus
				placeholder="PIN"
				aria-label="PIN"
				className="text-center text-2xl tracking-[8px]"
			/>
			{error && <Text className="text-center text-fill-danger">{error}</Text>}
			<Button variant="brand" onPress={submit} disabled={pin.length < 4 || busy}>
				<Text>Unlock</Text>
			</Button>
			<Button variant="ghost" onPress={() => showLogin(user.username ?? undefined)}>
				<Text className="text-foreground-brand">Use password</Text>
			</Button>
			<Button variant="ghost" onPress={onBack}>
				<Text className="text-foreground-brand">Back</Text>
			</Button>
		</AuthLayout>
	)
}
