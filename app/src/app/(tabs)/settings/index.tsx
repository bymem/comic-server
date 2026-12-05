import { router } from 'expo-router'
import { LibraryBig, LogOut, Tag } from 'lucide-react-native'

import { useLibrariesList } from '~/api/generated'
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
				<ListRow label={user?.username ?? ''} value={user?.isAdmin ? 'Admin' : 'Reader'} />
			</ListGroup>

			{user?.isAdmin && (
				<ListGroup title="Server">
					<ListRow
						icon={LibraryBig}
						label="Libraries"
						value={libraries.data ? String(libraries.data.length) : undefined}
						onPress={() => router.push('/settings/libraries')}
					/>
					<ListRow icon={Tag} label="Tags" onPress={() => router.push('/settings/tags')} />
				</ListGroup>
			)}

			<ListGroup>
				<ListRow icon={LogOut} label="Log out" destructive onPress={logout} />
			</ListGroup>
		</Screen>
	)
}
