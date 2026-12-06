import { router } from 'expo-router'
import { Plus } from 'lucide-react-native'
import { ActivityIndicator } from 'react-native'

import { useUsersList } from '~/api/generated'
import { Avatar } from '~/components/Avatar'
import { ListGroup, ListRow } from '~/components/List'
import { Screen } from '~/components/Screen'
import { userSummary } from '~/components/UserForm'
import { Button, Icon, Text } from '~/components/ui'

/** Settings → Users (admin, spec 5.7): everyone on the server. Only the admin adds people. */
export default function UsersScreen() {
	const users = useUsersList()

	return (
		<Screen title="Users" backTo="/settings" backLabel="Settings" onRefresh={users.refetch} refreshing={users.isRefetching}>
			{users.isLoading && <ActivityIndicator />}
			{!!users.data?.length && (
				<ListGroup>
					{users.data.map((user) => (
						<ListRow
							key={user.id}
							leading={<Avatar user={user} size={36} />}
							label={user.username ?? ''}
							description={userSummary(user)}
							onPress={() => router.push(`/settings/users/${user.id}`)}
						/>
					))}
				</ListGroup>
			)}
			<Button variant="outline" onPress={() => router.push('/settings/users/new')} className="flex-row gap-2 self-start">
				<Icon as={Plus} size={18} className="text-foreground" />
				<Text>Add user</Text>
			</Button>
		</Screen>
	)
}
