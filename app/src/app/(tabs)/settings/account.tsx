import { useState } from 'react'
import { ActivityIndicator, View } from 'react-native'

import { errorMessage } from '~/api/fetcher'
import {
	accountChangePassword,
	accountDeleteAvatar,
	accountDeleteDevice,
	accountRemovePin,
	accountSetAvatar,
	accountSetPin,
	type DeviceDto,
	useAccountListDevices,
} from '~/api/generated'
import { Avatar } from '~/components/Avatar'
import { ListGroup, ListRow } from '~/components/List'
import { Screen } from '~/components/Screen'
import { Button, Input, Text } from '~/components/ui'
import { confirm } from '~/lib/confirm'
import { timeAgo } from '~/lib/format'
import { pickImage } from '~/lib/pickImage'
import { useAuthStore } from '~/stores/auth'

const platformNames: Record<string, string> = { Web: 'Web', Ios: 'iPhone / iPad', Android: 'Android', Tv: 'TV', Other: 'Other' }

/** Settings → Account (spec 5.2, 5.3, 5.7): profile picture, password, this device's PIN, logged-in devices. */
export default function AccountScreen() {
	const user = useAuthStore((state) => state.user)

	return (
		<Screen title="Account" backTo="/settings" backLabel="Settings">
			{user && <Picture />}
			<Password />
			<Pin />
			<Devices />
		</Screen>
	)
}

function Picture() {
	const user = useAuthStore((state) => state.user)!
	const updateUser = useAuthStore((state) => state.updateUser)
	const [busy, setBusy] = useState(false)
	const [error, setError] = useState<string>()

	const run = async (action: () => Promise<typeof user>) => {
		setBusy(true)
		setError(undefined)
		try {
			updateUser(await action())
		} catch (e) {
			setError(errorMessage(e))
		} finally {
			setBusy(false)
		}
	}

	const choose = async () => {
		const file = await pickImage()
		if (file) {
			await run(() => accountSetAvatar({ file }))
		}
	}

	return (
		<View className="flex-row items-center gap-4">
			<Avatar user={user} size={72} />
			<View className="flex-1 gap-2">
				<Text size="lg" className="font-semibold">
					{user.username}
				</Text>
				<View className="flex-row flex-wrap gap-2">
					<Button variant="outline" size="sm" onPress={choose} disabled={busy}>
						<Text>{user.avatarUpdatedAt ? 'Change picture' : 'Add a picture'}</Text>
					</Button>
					{user.avatarUpdatedAt && (
						<Button variant="ghost" size="sm" onPress={() => run(accountDeleteAvatar)} disabled={busy}>
							<Text className="text-fill-danger">Remove</Text>
						</Button>
					)}
					{busy && <ActivityIndicator />}
				</View>
				{error && <Text className="text-fill-danger">{error}</Text>}
			</View>
		</View>
	)
}

function Password() {
	const [current, setCurrent] = useState('')
	const [next, setNext] = useState('')
	const [repeat, setRepeat] = useState('')
	const [message, setMessage] = useState<{ text: string; ok: boolean }>()
	const [busy, setBusy] = useState(false)
	const devices = useAccountListDevices()

	const problem = next.length > 0 && next.length < 6 ? 'At least 6 characters.' : repeat && repeat !== next ? "The passwords don't match." : undefined

	const save = async () => {
		setBusy(true)
		try {
			await accountChangePassword({ currentPassword: current, newPassword: next })
			setCurrent('')
			setNext('')
			setRepeat('')
			setMessage({ text: 'Password changed. Your other devices were logged out.', ok: true })
			devices.refetch()
		} catch (e) {
			setMessage({ text: errorMessage(e), ok: false })
		} finally {
			setBusy(false)
		}
	}

	return (
		<View className="gap-3">
			<Text size="sm" className="px-1 font-semibold uppercase tracking-wide text-foreground-muted">
				Change password
			</Text>
			<Input label="Current password" value={current} onChangeText={setCurrent} secureTextEntry autoComplete="current-password" />
			<Input label="New password" value={next} onChangeText={setNext} secureTextEntry autoComplete="new-password" />
			<Input label="New password again" value={repeat} onChangeText={setRepeat} secureTextEntry autoComplete="new-password" errorMessage={problem} />
			{message && <Text className={message.ok ? 'text-foreground-muted' : 'text-fill-danger'}>{message.text}</Text>}
			<Button variant="brand" onPress={save} disabled={busy || !current || !next || next !== repeat || !!problem} className="self-start">
				<Text>Change password</Text>
			</Button>
		</View>
	)
}

/** The PIN for this device (spec 5.3): quick login from "Who's reading?" here, and only here. */
function Pin() {
	const devices = useAccountListDevices()
	const loadPinUsers = useAuthStore((state) => state.loadPinUsers)
	const hasPin = devices.data?.find((device) => device.isCurrent)?.hasPin ?? false
	const [editing, setEditing] = useState(false)
	const [pin, setPin] = useState('')
	const [repeat, setRepeat] = useState('')
	const [error, setError] = useState<string>()

	const digits = (text: string) => text.replace(/\D/g, '').slice(0, 6)
	const problem = pin && !/^\d{4,6}$/.test(pin) ? '4 to 6 digits.' : repeat && repeat !== pin ? "The PINs don't match." : undefined

	const done = async () => {
		setEditing(false)
		setPin('')
		setRepeat('')
		await Promise.all([devices.refetch(), loadPinUsers()])
	}

	const save = async () => {
		try {
			await accountSetPin({ pin })
			await done()
		} catch (e) {
			setError(errorMessage(e))
		}
	}

	return (
		<View className="gap-3">
			<Text size="sm" className="px-1 font-semibold uppercase tracking-wide text-foreground-muted">
				PIN for this device
			</Text>
			<Text className="px-1 text-foreground-muted">
				{hasPin
					? 'You can log in here with your PIN from “Who’s reading?”. It only works on this device; 5 wrong tries turn it off.'
					: 'Set a 4–6 digit PIN to log in here quickly from “Who’s reading?” — handy on a shared iPad.'}
			</Text>
			{editing ? (
				<>
					<Input label="New PIN" value={pin} onChangeText={(text) => setPin(digits(text))} secureTextEntry keyboardType="number-pad" inputMode="numeric" maxLength={6} />
					<Input
						label="PIN again"
						value={repeat}
						onChangeText={(text) => setRepeat(digits(text))}
						secureTextEntry
						keyboardType="number-pad"
						inputMode="numeric"
						maxLength={6}
						errorMessage={problem}
					/>
					{error && <Text className="text-fill-danger">{error}</Text>}
					<View className="flex-row gap-2">
						<Button variant="brand" onPress={save} disabled={!!problem || pin.length < 4 || pin !== repeat}>
							<Text>Save PIN</Text>
						</Button>
						<Button variant="ghost" onPress={() => setEditing(false)}>
							<Text>Cancel</Text>
						</Button>
					</View>
				</>
			) : (
				<View className="flex-row gap-2">
					<Button variant="outline" onPress={() => setEditing(true)} disabled={!devices.data}>
						<Text>{hasPin ? 'Change PIN' : 'Set a PIN'}</Text>
					</Button>
					{hasPin && (
						<Button variant="ghost" onPress={() => accountRemovePin().then(done)}>
							<Text className="text-fill-danger">Remove PIN</Text>
						</Button>
					)}
				</View>
			)}
		</View>
	)
}

function Devices() {
	const devices = useAccountListDevices()
	const logout = useAuthStore((state) => state.logout)

	const remove = async (device: DeviceDto) => {
		if (device.isCurrent) {
			if (await confirm('Log out of this device?', 'You will need your password to log in again.', 'Log out')) {
				await logout()
			}
			return
		}
		if (await confirm(`Log out “${device.name}”?`, 'It will need the password to log in again.', 'Log out')) {
			await accountDeleteDevice(device.id!)
			devices.refetch()
		}
	}

	return (
		<ListGroup title="Devices" footer="Every device logged in to your account. Logging one out also removes its PIN.">
			{devices.isLoading && <ActivityIndicator className="py-3" />}
			{devices.data?.map((device) => (
				<ListRow
					key={device.id}
					label={device.isCurrent ? `${device.name} (this device)` : (device.name ?? '')}
					description={`${platformNames[device.platform ?? 'Other']} · last used ${device.isCurrent ? 'now' : timeAgo(device.lastSeenAt)}${device.hasPin ? ' · PIN' : ''}`}
					right={
						<Button variant="ghost" size="sm" onPress={() => remove(device)} aria-label={`Log out ${device.name}`}>
							<Text className="text-fill-danger">Log out</Text>
						</Button>
					}
				/>
			))}
		</ListGroup>
	)
}
