import { useQueryClient } from '@tanstack/react-query'
import { router } from 'expo-router'
import { useState } from 'react'

import { errorMessage } from '~/api/fetcher'
import { usersCreate } from '~/api/generated'
import { Screen } from '~/components/Screen'
import { UserForm, type UserFormValues, userFormValues } from '~/components/UserForm'
import { Button, Input, Text } from '~/components/ui'

/** Settings → Users → Add user. */
export default function NewUserScreen() {
	const queryClient = useQueryClient()
	const [values, setValues] = useState<UserFormValues>(userFormValues())
	const [password, setPassword] = useState('')
	const [error, setError] = useState<string>()
	const [busy, setBusy] = useState(false)

	const create = async () => {
		setBusy(true)
		setError(undefined)
		try {
			const user = await usersCreate({ ...values, password })
			await queryClient.invalidateQueries({ queryKey: ['/api/v1/users'] })
			router.replace(`/settings/users/${user.id}`)
		} catch (e) {
			setError(errorMessage(e))
		} finally {
			setBusy(false)
		}
	}

	return (
		<Screen title="Add user" backTo="/settings/users" backLabel="Users">
			<UserForm values={values} onChange={setValues} />
			<Input
				label="Password"
				value={password}
				onChangeText={setPassword}
				secureTextEntry
				autoComplete="new-password"
				errorMessage={password && password.length < 6 ? 'At least 6 characters.' : undefined}
			/>
			<Text size="sm" className="px-1 text-foreground-muted">
				Give the password to the person; they can change it under Settings → Account.
			</Text>
			{error && <Text className="text-fill-danger">{error}</Text>}
			<Button variant="brand" onPress={create} disabled={busy || !values.username.trim() || password.length < 6} className="self-start">
				<Text>Add user</Text>
			</Button>
		</Screen>
	)
}
