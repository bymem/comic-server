import { router } from 'expo-router'
import { ArrowLeftRight, LogOut, Settings } from 'lucide-react-native'
import { View } from 'react-native'

import { Avatar } from '~/components/Avatar'
import { MenuButton, MenuDivider, MenuItem } from '~/components/MenuButton'
import { Text } from '~/components/ui'
import { useAuthStore } from '~/stores/auth'

/** The signed-in user's avatar; opens a small menu: Switch user, Settings, Log out. */
export function AccountMenu() {
	const user = useAuthStore((state) => state.user)
	const logout = useAuthStore((state) => state.logout)
	if (!user) {
		return null
	}

	return (
		<MenuButton
			label="Account"
			menu={
				<>
					<View className="flex-row items-center gap-3 px-3 py-2.5">
						<Avatar user={user} size={32} />
						<Text numberOfLines={1} className="flex-1 font-semibold">
							{user.username}
						</Text>
					</View>
					<MenuDivider />
					{/* Logging out keeps you on this device's "Who's reading?", so it's also how to switch */}
					<MenuItem icon={ArrowLeftRight} label="Switch user" onPress={logout} />
					<MenuItem icon={Settings} label="Settings" onPress={() => router.navigate('/settings')} />
					<MenuItem icon={LogOut} label="Log out" destructive onPress={logout} />
				</>
			}
		>
			<Avatar user={user} size={40} />
		</MenuButton>
	)
}
