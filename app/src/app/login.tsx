import { useState } from 'react'

import { errorMessage } from '~/api/fetcher'
import { useAuthLogin } from '~/api/generated'
import { AuthLayout } from '~/components/AuthLayout'
import { Button, Input, Text } from '~/components/ui'
import { webDeviceName } from '~/lib/deviceName'
import { installId } from '~/lib/installId'
import { useAuthStore } from '~/stores/auth'

export default function LoginScreen() {
	const signedIn = useAuthStore((state) => state.signedIn)
	const hasPins = useAuthStore((state) => state.pinUsers.length > 0)
	const showChooser = useAuthStore((state) => state.showChooser)
	const [username, setUsername] = useState('')
	const [password, setPassword] = useState('')

	const login = useAuthLogin({
		mutation: { onSuccess: (response) => response.user && signedIn(response.user) },
	})

	const submit = () => {
		if (username && password && !login.isPending) {
			login.mutate({ data: { username, password, deviceName: webDeviceName(), platform: 'Web', installId: installId() } })
		}
	}

	return (
		<AuthLayout title="Sign in">
			<Input
				label="Username"
				value={username}
				onChangeText={setUsername}
				autoCapitalize="none"
				autoCorrect={false}
				autoComplete="username"
				autoFocus
				returnKeyType="next"
			/>
			<Input
				label="Password"
				value={password}
				onChangeText={setPassword}
				secureTextEntry
				autoComplete="current-password"
				onSubmitEditing={submit}
			/>
			{login.isError && <Text className="text-fill-danger">{errorMessage(login.error)}</Text>}
			<Button variant="brand" onPress={submit} disabled={!username || !password || login.isPending}>
				<Text>{login.isPending ? 'Signing in…' : 'Sign in'}</Text>
			</Button>
			{hasPins && (
				<Button variant="ghost" onPress={showChooser}>
					<Text className="text-foreground-brand">Who's reading?</Text>
				</Button>
			)}
		</AuthLayout>
	)
}
