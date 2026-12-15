import { ArrowLeftRight, LogOut, Server } from 'lucide-react-native'

import { AccentPicker } from '~/components/AccentPicker'
import { Avatar } from '~/components/Avatar'
import { ListGroup, ListRow } from '~/components/List'
import { Screen } from '~/components/Screen'
import { useAuthStore } from '~/stores/auth'

/**
 * TV (SettingsScreen.tsx elsewhere): only who's signed in, the accent colour (the TV is always dark) and leaving.
 * The account, stats, lists, app passwords and server administration are for the website and the phone.
 */
export default function SettingsScreen() {
	const user = useAuthStore((state) => state.user)
	const logout = useAuthStore((state) => state.logout)
	const changeServer = useAuthStore((state) => state.changeServer)

	return (
		<Screen title="Settings">
			<ListGroup title="Account">
				{/* Who's signed in, nothing to open */}
				<ListRow leading={user && <Avatar user={user} size={36} />} label={user?.username ?? ''} value={user?.isAdmin ? 'Admin' : 'Reader'} />
			</ListGroup>

			<ListGroup title="Appearance" footer="Saved on this device.">
				<AccentPicker />
			</ListGroup>

			<ListGroup>
				{/* The same as logging out: this device's login page still lists you */}
				<ListRow icon={ArrowLeftRight} label="Switch user" description="Back to the login page" onPress={logout} />
				{/* Another server's address (logs out first; the login card then asks for the address) */}
				<ListRow
					icon={Server}
					label="Change server"
					onPress={async () => {
						await logout()
						changeServer()
					}}
				/>
				<ListRow icon={LogOut} label="Log out" destructive onPress={logout} />
			</ListGroup>
		</Screen>
	)
}
