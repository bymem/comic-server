import { router } from 'expo-router'
import { ArrowLeftRight, LogOut, Settings } from 'lucide-react-native'
import { View } from 'react-native'

import { Avatar } from '~/components/Avatar'
import { MenuButton, MenuDivider, MenuItem } from '~/components/MenuButton'
import { Text } from '~/components/ui'
import { useAuthStore } from '~/stores/auth'

/**
 * The signed-in user's avatar; opens a small menu: Switch user, Settings, Log out.
 * `sidebar`: the desktop sidebar's row at its foot (avatar and name), the menu opening upwards.
 */
export function AccountMenu({ sidebar }: { sidebar?: boolean }) {
	const user = useAuthStore((state) => state.user)
	const logout = useAuthStore((state) => state.logout)
	if (!user) {
		return null
	}

	return (
		<MenuButton
			label="Account"
			bare={sidebar}
			up={sidebar}
			className={sidebar ? 'squircle mt-auto rounded-lg px-2.5 py-1.5 web:hover:bg-background-surface-hover' : undefined}
			menu={
				<>
					<View className="flex-row items-center gap-3 px-3 py-2.5">
						<Avatar user={user} size={32} />
						<Text numberOfLines={1} className="flex-1 font-semibold">
							{user.username}
						</Text>
					</View>
					<MenuDivider />
					{/* Logging out keeps you on this device's login page, so it's also how to switch */}
					<MenuItem icon={ArrowLeftRight} label="Switch user" onPress={logout} />
					<MenuItem icon={Settings} label="Settings" onPress={() => router.navigate('/settings')} />
					<MenuItem icon={LogOut} label="Log out" destructive onPress={logout} />
				</>
			}
		>
			{sidebar ? (
				<>
					<Avatar user={user} size={24} />
					<Text size="sm" numberOfLines={1} className="flex-1 font-medium">
						{user.username}
					</Text>
				</>
			) : (
				<Avatar user={user} size={40} />
			)}
		</MenuButton>
	)
}
