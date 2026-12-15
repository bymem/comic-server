import { useQueryClient } from '@tanstack/react-query'
import { router, useLocalSearchParams } from 'expo-router'
import { useState } from 'react'
import { ActivityIndicator, View } from 'react-native'

import { errorMessage } from '~/api/fetcher'
import { type UserDto, usersDelete, usersRemovePin, usersResetPassword, usersUpdate, useUsersGet } from '~/api/generated'
import { Avatar } from '~/components/Avatar'
import { Screen } from '~/components/Screen'
import { UserForm, type UserFormValues, userFormValues } from '~/components/UserForm'
import { Button, Input, Text } from '~/components/ui'
import { confirm } from '~/lib/confirm'
import { useAuthStore } from '~/stores/auth'

/** Settings → Users → one user: role, permissions, restrictions, new password, remove PIN, delete. */
export default function UserScreen() {
	const { id } = useLocalSearchParams<{ id: string }>()
	const user = useUsersGet(id)

	return (
		<Screen title={user.data?.username ?? 'User'} backTo="/settings/users" backLabel="Users">
			{user.isLoading && <ActivityIndicator />}
			{user.isError && <Text className="text-fill-danger">{errorMessage(user.error)}</Text>}
			{/* Keyed so the form starts from the loaded values */}
			{user.data && <UserDetails key={user.data.id} user={user.data} />}
		</Screen>
	)
}

function UserDetails({ user }: { user: UserDto }) {
	const id = user.id!
	const queryClient = useQueryClient()
	const me = useAuthStore((state) => state.user)
	const isMe = me?.id === id
	const [values, setValues] = useState<UserFormValues>(userFormValues(user))
	const [saved, setSaved] = useState(userFormValues(user))
	const dirty = JSON.stringify(values) !== JSON.stringify(saved)
	const [error, setError] = useState<string>()
	const [busy, setBusy] = useState(false)
	const refresh = () => queryClient.invalidateQueries({ predicate: (query) => String(query.queryKey[0]).startsWith('/api/v1/users') })

	const save = async () => {
		setBusy(true)
		setError(undefined)
		try {
			const updated = await usersUpdate(id, values)
			setSaved(userFormValues(updated))
			setValues(userFormValues(updated))
			await refresh()
		} catch (e) {
			setError(errorMessage(e))
		} finally {
			setBusy(false)
		}
	}

	const remove = async () => {
		if (await confirm(`Delete “${user.username}”?`, 'Their account, reading progress and lists are removed. Books stay in the library.', 'Delete')) {
			try {
				await usersDelete(id)
				await refresh()
				router.replace('/settings/users')
			} catch (e) {
				setError(errorMessage(e))
			}
		}
	}

	return (
		<>
			<View className="flex-row items-center gap-3">
				<Avatar user={user} size={56} />
				<Text className="text-foreground-muted">{isMe ? 'This is you.' : `Added ${new Date(user.createdAt!).toLocaleDateString()}`}</Text>
			</View>
			<UserForm values={values} onChange={setValues} />
			{error && <Text className="text-fill-danger">{error}</Text>}
			<Button variant="brand" onPress={save} disabled={busy || !dirty || !values.username.trim()} className="self-start">
				<Text>Save</Text>
			</Button>

			<NewPassword userId={id} isMe={isMe} />
			{!isMe && user.hasPin && <RemovePin user={user} onRemoved={refresh} />}

			{!isMe && (
				<Button variant="destructive" onPress={remove} className="self-start">
					<Text className="text-fill-danger">Delete user</Text>
				</Button>
			)}
		</>
	)
}

/** The admin sets a new password (no email in the MVP); the user is logged out everywhere. */
function NewPassword({ userId, isMe }: { userId: string; isMe: boolean }) {
	const [password, setPassword] = useState('')
	const [message, setMessage] = useState<{ text: string; ok: boolean }>()

	if (isMe) {
		return null
	}

	const reset = async () => {
		try {
			await usersResetPassword(userId, { newPassword: password })
			setPassword('')
			setMessage({ text: 'Password set. They were logged out on all devices.', ok: true })
		} catch (e) {
			setMessage({ text: errorMessage(e), ok: false })
		}
	}

	return (
		<View className="gap-2">
			<Input label="New password" value={password} onChangeText={setPassword} secureTextEntry autoComplete="new-password" />
			{message && <Text className={message.ok ? 'text-foreground-muted' : 'text-fill-danger'}>{message.text}</Text>}
			<Button variant="outline" onPress={reset} disabled={password.length < 6} className="self-start">
				<Text>Set new password</Text>
			</Button>
		</View>
	)
}

/** A forgotten PIN: the admin removes it; the user signs in with the password and can set a new one under Account. */
function RemovePin({ user, onRemoved }: { user: UserDto; onRemoved: () => Promise<unknown> }) {
	const [error, setError] = useState<string>()

	const remove = async () => {
		if (!(await confirm(`Remove ${user.username}’s PIN?`, 'They sign in with their password and can set a new PIN under Account.', 'Remove PIN'))) {
			return
		}
		try {
			await usersRemovePin(user.id!)
			await onRemoved()
		} catch (e) {
			setError(errorMessage(e))
		}
	}

	return (
		<View className="gap-2">
			<Text className="text-foreground-muted">Has a PIN for quick sign-in.</Text>
			{error && <Text className="text-fill-danger">{error}</Text>}
			<Button variant="outline" onPress={remove} className="self-start">
				<Text>Remove PIN</Text>
			</Button>
		</View>
	)
}
