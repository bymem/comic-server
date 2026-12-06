import { useState } from 'react'
import { ActivityIndicator, View } from 'react-native'

import { errorMessage } from '~/api/fetcher'
import {
	accountChangePassword,
	accountDeleteAvatar,
	accountDeleteDevice,
	accountRemovePin,
	accountSetAvatar,
	type DeviceDto,
	useAccountListDevices,
} from '~/api/generated'
import { Avatar } from '~/components/Avatar'
import { ListGroup, ListRow } from '~/components/List'
import { PinForm } from '~/components/PinForm'
import { Screen } from '~/components/Screen'
import { Button, Input, Text } from '~/components/ui'
import { confirm } from '~/lib/confirm'
import { timeAgo } from '~/lib/format'
import { pickImage } from '~/lib/pickImage'
import { useAuthStore } from '~/stores/auth'

const platformNames: Record<string, string> = { Web: 'Web', Ios: 'iPhone / iPad', Android: 'Android', Tv: 'TV', Other: 'Other' }

/** Settings → Account (spec 5.2, 5.3, 5.7): profile picture, password, PIN, devices. */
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

/** The user's PIN (spec 5.3): quick login from "Who's reading?" on every device that remembers them. */
function Pin() {
	const user = useAuthStore((state) => state.user)
	const updateUser = useAuthStore((state) => state.updateUser)
	const hasPin = user?.hasPin ?? false
	const [editing, setEditing] = useState(false)

	const changed = (pinSet: boolean) => {
		setEditing(false)
		if (user) {
			updateUser({ ...user, hasPin: pinSet })
		}
	}

	return (
		<View className="gap-3">
			<Text size="sm" className="px-1 font-semibold uppercase tracking-wide text-foreground-muted">
				PIN
			</Text>
			<Text className="px-1 text-foreground-muted">
				{hasPin
					? 'You log in from “Who’s reading?” with your PIN on every device where you’ve logged in with your password. 5 wrong tries on a device need the password there once.'
					: 'Set a 4–6 digit PIN to log in quickly from “Who’s reading?” — handy on a shared iPad.'}
			</Text>
			{editing ? (
				<PinForm onSaved={() => changed(true)} onCancel={() => setEditing(false)} />
			) : (
				<View className="flex-row gap-2">
					<Button variant="outline" onPress={() => setEditing(true)}>
						<Text>{hasPin ? 'Change PIN' : 'Set a PIN'}</Text>
					</Button>
					{hasPin && (
						<Button variant="ghost" onPress={() => accountRemovePin().then(() => changed(false))}>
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
		const name = device.isCurrent ? 'this device' : `“${device.name}”`
		if (!(await confirm(`Remove ${name}?`, 'It logs you out there and forgets you on its “Who’s reading?”. You will need your password to log in there again.', 'Remove'))) {
			return
		}
		await accountDeleteDevice(device.id!)
		if (device.isCurrent) {
			await logout()
		} else {
			devices.refetch()
		}
	}

	return (
		<ListGroup title="Devices" footer="Devices you're logged in on, or that list you on “Who’s reading?”. Removing one logs you out there and forgets you.">
			{devices.isLoading && <ActivityIndicator className="py-3" />}
			{devices.data?.map((device) => (
				<ListRow
					key={device.id}
					label={device.isCurrent ? `${device.name} (this device)` : (device.name ?? '')}
					description={`${platformNames[device.platform ?? 'Other']} · last used ${device.isCurrent ? 'now' : timeAgo(device.lastSeenAt)}${device.loggedIn ? '' : ' · logged out'}`}
					right={
						<Button variant="ghost" size="sm" onPress={() => remove(device)} aria-label={`Remove ${device.name}`}>
							<Text className="text-fill-danger">Remove</Text>
						</Button>
					}
				/>
			))}
		</ListGroup>
	)
}
