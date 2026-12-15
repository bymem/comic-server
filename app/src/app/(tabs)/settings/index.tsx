import { router } from 'expo-router'
import { Activity, ArrowLeftRight, ChartColumn, KeyRound, LibraryBig, ListOrdered, LogOut, ScrollText, Server, Tag, Trash2, Users } from 'lucide-react-native'
import { Platform, View } from 'react-native'

import { useLibrariesList } from '~/api/generated'
import { Avatar } from '~/components/Avatar'
import { ListGroup, ListRow } from '~/components/List'
import { Screen } from '~/components/Screen'
import { Segmented } from '~/components/Segmented'
import { Text } from '~/components/ui'
import { accents } from '~/lib/accent'
import { useDesktopLayout } from '~/lib/useDesktopLayout'
import { cn } from '~/lib/utils'
import { type Accent, useAppearanceStore } from '~/stores/appearance'
import { useAuthStore } from '~/stores/auth'
import { Pressable } from '~/components/ui/pressable'

export default function SettingsScreen() {
	// Desktop: the sidebar lists the settings pages, so this is just General (appearance, switch user, log out)
	const desktop = useDesktopLayout()
	const user = useAuthStore((state) => state.user)
	const logout = useAuthStore((state) => state.logout)
	const changeServer = useAuthStore((state) => state.changeServer)
	const libraries = useLibrariesList({ query: { enabled: !!user?.isAdmin && !desktop } })
	const theme = useAppearanceStore((state) => state.theme)
	const setTheme = useAppearanceStore((state) => state.setTheme)
	const accent = useAppearanceStore((state) => state.accent)
	const setAccent = useAppearanceStore((state) => state.setAccent)

	return (
		<Screen title={desktop ? 'General' : 'Settings'}>
			{!desktop && (
				<ListGroup title="Account">
					<ListRow
						leading={user && <Avatar user={user} size={36} />}
						label={user?.username ?? ''}
						// TV: only who's signed in; the account, stats, lists and app passwords are managed on the phone or web
						description={Platform.isTV ? undefined : 'Picture, password and devices'}
						value={user?.isAdmin ? 'Admin' : 'Reader'}
						onPress={Platform.isTV ? undefined : () => router.push('/settings/account')}
					/>
					{!Platform.isTV && (
						<>
							<ListRow icon={ChartColumn} label="Reading stats" description="Time read, pages and finished books" onPress={() => router.push('/settings/stats')} />
							<ListRow icon={ListOrdered} label="Lists" description="New lists and their order on Home" onPress={() => router.push('/settings/lists')} />
							<ListRow icon={KeyRound} label="App passwords" description="For reader apps like Panels or Chunky" onPress={() => router.push('/settings/app-passwords')} />
						</>
					)}
				</ListGroup>
			)}

			<ListGroup title="Appearance" footer="Saved on this device.">
				{/* TV: always dark, so only the accent colour */}
				<View className={cn('p-2 desktop:p-1.5', Platform.isTV && 'hidden')}>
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
				<View className="flex-row items-center gap-3 px-4 pb-4 pt-2 desktop:gap-2 desktop:px-3 desktop:pb-3 desktop:pt-1" role="radiogroup" aria-label="Accent colour">
					{(Object.keys(accents) as Accent[]).map((key) => (
						<Pressable
							key={key}
							onPress={() => setAccent(key)}
							role="radio"
							aria-checked={accent === key}
							aria-label={accents[key].label}
							className={cn('h-10 w-10 items-center justify-center rounded-full border-2 desktop:h-7 desktop:w-7', accent === key ? 'border-foreground' : 'border-transparent')}
						>
							<View className="h-7 w-7 rounded-full desktop:h-5 desktop:w-5" style={{ backgroundColor: accents[key].fill }} />
						</Pressable>
					))}
					<Text size="sm" className="text-foreground-muted">
						{accents[accent].label}
					</Text>
				</View>
			</ListGroup>

			{/* TV: no server administration, that's for the website and the phone */}
			{!desktop && !Platform.isTV && user?.isAdmin && (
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
				{/* TV: another server's address (logs out first; the login card then asks for the address) */}
				{Platform.isTV && (
					<ListRow
						icon={Server}
						label="Change server"
						onPress={async () => {
							await logout()
							changeServer()
						}}
					/>
				)}
				<ListRow icon={LogOut} label="Log out" destructive onPress={logout} />
			</ListGroup>
		</Screen>
	)
}
