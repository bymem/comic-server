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
	const remembersSomeone = useAuthStore((state) => state.deviceUsers.length > 0)
	const showChooser = useAuthStore((state) => state.showChooser)
	// Picked on "Who's reading?": only the password is missing
	const picked = useAuthStore((state) => state.loginUsername)
	const [username, setUsername] = useState(picked ?? '')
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
		<AuthLayout title="Sign in">
			<Input
				label="Username"
				value={username}
				onChangeText={setUsername}
				autoCapitalize="none"
				autoCorrect={false}
				autoComplete="username"
				autoFocus={!picked}
				returnKeyType="next"
			/>
			<Input
				label="Password"
				value={password}
				onChangeText={setPassword}
				secureTextEntry
				autoComplete="current-password"
				autoFocus={!!picked}
				onSubmitEditing={submit}
			/>
			{login.isError && <Text className="text-fill-danger">{errorMessage(login.error)}</Text>}
			<Button variant="brand" onPress={submit} disabled={!username || !password || login.isPending}>
				<Text>{login.isPending ? 'Signing in…' : 'Sign in'}</Text>
			</Button>
			{remembersSomeone && (
				<Button variant="ghost" onPress={showChooser}>
					<Text className="text-foreground-brand">Who's reading?</Text>
				</Button>
			)}
		</AuthLayout>
	)
}
