import { router } from 'expo-router'
import { Activity, ArrowLeftRight, ChartColumn, KeyRound, LibraryBig, ListOrdered, LogOut, ScrollText, Server, Tag, Trash2, Users } from 'lucide-react-native'
import { View } from 'react-native'

import { useLibrariesList } from '~/api/generated'
import { Avatar } from '~/components/Avatar'
import { ListGroup, ListRow } from '~/components/List'
import { Screen } from '~/components/Screen'
import { Segmented } from '~/components/Segmented'
import { AccentPicker } from '~/components/AccentPicker'
import { useDesktopLayout } from '~/lib/useDesktopLayout'
import { useAppearanceStore } from '~/stores/appearance'
import { useAuthStore } from '~/stores/auth'

/** Settings (TV: SettingsScreen.tv.tsx). */
export default function SettingsScreen() {
	// Desktop: the sidebar lists the settings pages, so this is just General (appearance, switch user, log out)
	const desktop = useDesktopLayout()
	const user = useAuthStore((state) => state.user)
	const logout = useAuthStore((state) => state.logout)
	const libraries = useLibrariesList({ query: { enabled: !!user?.isAdmin && !desktop } })
	const theme = useAppearanceStore((state) => state.theme)
	const setTheme = useAppearanceStore((state) => state.setTheme)

	return (
		<Screen title={desktop ? 'General' : 'Settings'}>
			{!desktop && (
				<ListGroup title="Account">
					<ListRow
						leading={user && <Avatar user={user} size={36} />}
						label={user?.username ?? ''}
						description="Picture, password and devices"
						value={user?.isAdmin ? 'Admin' : 'Reader'}
						onPress={() => router.push('/settings/account')}
					/>
					<ListRow icon={ChartColumn} label="Reading stats" description="Time read, pages and finished books" onPress={() => router.push('/settings/stats')} />
					<ListRow icon={ListOrdered} label="Lists" description="New lists and their order on Home" onPress={() => router.push('/settings/lists')} />
					<ListRow icon={KeyRound} label="App passwords" description="For reader apps like Panels or Chunky" onPress={() => router.push('/settings/app-passwords')} />
				</ListGroup>
			)}

			<ListGroup title="Appearance" footer="Saved on this device.">
				<View className="p-2 desktop:p-1.5">
					<Segmented
						options={[
							{ value: 'system', label: 'Automatic' },
							{ value: 'light', label: 'Light' },
							{ value: 'dark', label: 'Dark' },
						]}
						value={theme}
						onChange={setTheme}
					/>
				</View>
				<AccentPicker />
			</ListGroup>

			{!desktop && user?.isAdmin && (
				<ListGroup title="Server">
					<ListRow icon={Server} label="Server" description="Storage, version and public address" onPress={() => router.push('/settings/server')} />
					<ListRow
						icon={LibraryBig}
						label="Libraries"
						value={libraries.data ? String(libraries.data.length) : undefined}
						onPress={() => router.push('/settings/libraries')}
					/>
					<ListRow icon={Users} label="Users" onPress={() => router.push('/settings/users')} />
					<ListRow icon={Tag} label="Tags" onPress={() => router.push('/settings/tags')} />
					<ListRow icon={Trash2} label="Marked for deletion" onPress={() => router.push('/settings/marked')} />
					<ListRow icon={Activity} label="Jobs" description="Scans and covers, running and past" onPress={() => router.push('/settings/jobs')} />
					<ListRow icon={ScrollText} label="Logs" description="Server warnings and errors" onPress={() => router.push('/settings/logs')} />
				</ListGroup>
			)}

			<ListGroup>
				{/* The same as logging out: this device's login page still lists you */}
				<ListRow icon={ArrowLeftRight} label="Switch user" description="Back to the login page" onPress={logout} />
				<ListRow icon={LogOut} label="Log out" destructive onPress={logout} />
			</ListGroup>
		</Screen>
	)
}
