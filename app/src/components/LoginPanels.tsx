import { useState } from 'react'
import { View } from 'react-native'

import { errorMessage } from '~/api/fetcher'
import { authPinLogin, type DeviceUserDto, useAuthLogin } from '~/api/generated'
import { Avatar } from '~/components/Avatar'
import { type PinResult, PinPad } from '~/components/PinPad'
import { TextLink } from '~/components/TextLink'
import { Button, Input, Text } from '~/components/ui'
import { deviceName, devicePlatform } from '~/lib/deviceName'
import { installId } from '~/lib/installId'
import { useAuthStore } from '~/stores/auth'

/** Avatar, four dots (shaking on a wrong PIN), a fixed-height message line, the keypad and "Use password". */
export function PinPanel({ user, onUsePassword }: { user: DeviceUserDto; onUsePassword: () => void }) {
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
export function PasswordPanel({ username: initial }: { username: string }) {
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
