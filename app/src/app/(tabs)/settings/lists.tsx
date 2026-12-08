import { router } from 'expo-router'
import { ArrowUpDown, Plus } from 'lucide-react-native'
import { useState } from 'react'
import { View } from 'react-native'

import { readingListsCreate } from '~/api/generated'
import { useRefreshReadingLists } from '~/components/browse/ReadingListPicker'
import { ListGroup, ListRow } from '~/components/List'
import { ReorderList } from '~/components/ReorderList'
import { Screen } from '~/components/Screen'
import { Sheet } from '~/components/Sheet'
import { Button, RawInput, Text } from '~/components/ui'
import { useSmartListPins } from '~/hooks/useSmartListPins'

/** Settings → Lists: make smart and reading lists, and order the smart lists pinned to Home. Browsing them is on Lists. */
export default function ListSettingsScreen() {
	const pins = useSmartListPins()
	const refresh = useRefreshReadingLists()
	const [ordering, setOrdering] = useState(false)
	const [name, setName] = useState('')

	const create = async () => {
		const clean = name.trim()
		if (!clean) {
			return
		}
		const list = await readingListsCreate({ name: clean })
		setName('')
		await refresh()
		router.push(`/lists/reading-list/${list.id}`)
	}

	return (
		<Screen title="Lists" backTo="/settings" backLabel="Settings">
			<ListGroup title="Smart lists" footer='Smart lists collect books by rules, e.g. "unread books by Alan Moore".'>
				<ListRow icon={Plus} label="New smart list" onPress={() => router.push('/lists/smart/new')} />
				{pins.pinned.length > 1 && <ListRow icon={ArrowUpDown} label="Order on Home" onPress={() => setOrdering(true)} />}
			</ListGroup>

			<ListGroup title="Reading lists" footer='Books in the order you choose. "Add to list" on a book adds it to one.'>
				<View className="flex-row gap-2 p-2">
					<RawInput value={name} onChangeText={setName} placeholder="New reading list" aria-label="New reading list name" onSubmitEditing={create} className="flex-1" />
					<Button variant="brand" onPress={create} disabled={!name.trim()}>
						<Text>Create</Text>
					</Button>
				</View>
			</ListGroup>

			{ordering && (
				<Sheet title="Order on Home" onClose={() => setOrdering(false)}>
					<View className="squircle overflow-hidden rounded-xl bg-background-surface">
						<ReorderList
							key={pins.pinned.map((list) => list.id).join()}
							items={pins.pinned}
							keyOf={(list) => list.id!}
							rowHeight={52}
							onReorder={(ordered) => pins.reorder(ordered.map((list) => list.id!))}
							renderRow={(list) => <Text className="px-4">{list.name}</Text>}
						/>
					</View>
				</Sheet>
			)}
		</Screen>
	)
}
