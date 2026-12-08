import { X } from 'lucide-react-native'
import { useState } from 'react'
import { Pressable, View } from 'react-native'

import { errorMessage } from '~/api/fetcher'
import { authPinLogin, type DeviceUserDto } from '~/api/generated'
import { AuthLayout } from '~/components/AuthLayout'
import { Avatar } from '~/components/Avatar'
import { PinLockSheet } from '~/components/PinLockSheet'
import { Button, Icon, Text } from '~/components/ui'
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
			{chosen && <PinLogin user={chosen} onClose={() => setChosen(undefined)} />}
		</AuthLayout>
	)
}

/** The lock-screen PIN sheet for one person; signing in moves the app on. */
function PinLogin({ user, onClose }: { user: DeviceUserDto; onClose: () => void }) {
	const signedIn = useAuthStore((state) => state.signedIn)
	const loadDeviceUsers = useAuthStore((state) => state.loadDeviceUsers)
	const showLogin = useAuthStore((state) => state.showLogin)

	const submit = async (pin: string) => {
		try {
			const response = await authPinLogin({ installId: installId(), userId: user.id!, pin, platform: 'Web' })
			signedIn(response.user!)
			return null
		} catch (e) {
			// The 5th wrong PIN blocked it here: this person needs the password now
			await loadDeviceUsers()
			if (!useAuthStore.getState().deviceUsers.some((item) => item.id === user.id && item.hasPin)) {
				showLogin(user.username ?? undefined)
			}
			return errorMessage(e)
		}
	}

	return <PinLockSheet user={user} onSubmit={submit} onUsePassword={() => showLogin(user.username ?? undefined)} onClose={onClose} />
}
