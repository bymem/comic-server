import { useState } from 'react'
import { Pressable, View } from 'react-native'

import { errorMessage } from '~/api/fetcher'
import { authPinLogin, type PinUserDto } from '~/api/generated'
import { AuthLayout } from '~/components/AuthLayout'
import { Avatar } from '~/components/Avatar'
import { Button, RawInput, Text } from '~/components/ui'
import { installId } from '~/lib/installId'
import { useAuthStore } from '~/stores/auth'

/** "Who's reading?" (spec 5.3): everyone with a PIN on this device; tap yourself, enter your PIN. */
export default function WhoScreen() {
	const pinUsers = useAuthStore((state) => state.pinUsers)
	const showLogin = useAuthStore((state) => state.showLogin)
	const [chosen, setChosen] = useState<PinUserDto>()

	if (chosen) {
		return <PinEntry user={chosen} onBack={() => setChosen(undefined)} />
	}

	return (
		<AuthLayout title="Who's reading?">
			<View className="flex-row flex-wrap justify-center gap-6 py-2">
				{pinUsers.map((user) => (
					<Pressable key={user.id} onPress={() => setChosen(user)} className="w-24 items-center gap-2" role="button" aria-label={user.username ?? ''}>
						<Avatar user={user} size={80} />
						<Text className="text-center font-medium" numberOfLines={1}>
							{user.username}
						</Text>
					</Pressable>
				))}
			</View>
			<Button variant="ghost" onPress={showLogin}>
				<Text className="text-foreground-brand">Someone else</Text>
			</Button>
		</AuthLayout>
	)
}

function PinEntry({ user, onBack }: { user: PinUserDto; onBack: () => void }) {
	const signedIn = useAuthStore((state) => state.signedIn)
	const loadPinUsers = useAuthStore((state) => state.loadPinUsers)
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
			// The 5th wrong PIN turned it off: this person needs the password now
			await loadPinUsers()
			if (!useAuthStore.getState().pinUsers.some((item) => item.id === user.id)) {
				showLogin()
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
			<Button variant="ghost" onPress={onBack}>
				<Text className="text-foreground-brand">Back</Text>
			</Button>
		</AuthLayout>
	)
}
