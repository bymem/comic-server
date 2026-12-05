import { View } from 'react-native'

import { Screen } from '~/components/Screen'
import { Button, Text } from '~/components/ui'
import { useAuthStore } from '~/stores/auth'

export default function SettingsScreen() {
	const user = useAuthStore((state) => state.user)
	const logout = useAuthStore((state) => state.logout)

	return (
		<Screen title="Settings">
			<View className="squircle gap-1 rounded-2xl bg-background-surface p-4">
				<Text size="sm" className="text-foreground-muted">
					Signed in as
				</Text>
				<Text size="lg" className="font-semibold">
					{user?.username}
					{user?.isAdmin && <Text className="text-foreground-brand"> · Admin</Text>}
				</Text>
			</View>
			<Button variant="outline" onPress={logout} className="self-start">
				<Text>Log out</Text>
			</Button>
		</Screen>
	)
}
