import { router } from 'expo-router'
import { Activity, ArrowLeftRight, ChartColumn, KeyRound, LibraryBig, LogOut, ScrollText, Tag, Trash2, Users } from 'lucide-react-native'

import { useLibrariesList } from '~/api/generated'
import { Avatar } from '~/components/Avatar'
import { ListGroup, ListRow } from '~/components/List'
import { Screen } from '~/components/Screen'
import { useAuthStore } from '~/stores/auth'

export default function SettingsScreen() {
	const user = useAuthStore((state) => state.user)
	const logout = useAuthStore((state) => state.logout)
	const libraries = useLibrariesList({ query: { enabled: !!user?.isAdmin } })

	return (
		<Screen title="Settings">
			<ListGroup title="Account">
				<ListRow
					leading={user && <Avatar user={user} size={36} />}
					label={user?.username ?? ''}
					description="Picture, password and devices"
					value={user?.isAdmin ? 'Admin' : 'Reader'}
					onPress={() => router.push('/settings/account')}
				/>
				<ListRow icon={ChartColumn} label="Reading stats" description="Time read, pages and finished books" onPress={() => router.push('/settings/stats')} />
				<ListRow icon={KeyRound} label="App passwords" description="For reader apps like Panels or Chunky" onPress={() => router.push('/settings/app-passwords')} />
			</ListGroup>

			{user?.isAdmin && (
				<ListGroup title="Server">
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
				{/* The same as logging out: this device still lists you on "Who's reading?" */}
				<ListRow icon={ArrowLeftRight} label="Switch user" description="Back to “Who’s reading?”" onPress={logout} />
				<ListRow icon={LogOut} label="Log out" destructive onPress={logout} />
			</ListGroup>
		</Screen>
	)
}
