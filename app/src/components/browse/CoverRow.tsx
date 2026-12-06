import { ChevronRight } from 'lucide-react-native'
import type { ReactElement } from 'react'
import { FlatList, Pressable, View } from 'react-native'

import { Icon, Text } from '~/components/ui'
import { useGrid } from '~/lib/useGrid'

type Props<T> = {
	title: string
	/** Makes the title a link to the whole list. */
	onTitlePress?: () => void
	items: T[]
	keyOf: (item: T) => string
	renderItem: (item: T, width: number) => ReactElement
}

/** A titled, horizontally scrolling row of covers (Home, Search). Covers are the grid's size. */
export function CoverRow<T>({ title, onTitlePress, items, keyOf, renderItem }: Props<T>) {
	const { coverWidth, gap } = useGrid()
	if (items.length === 0) {
		return null
	}

	return (
		<View className="gap-2">
			{onTitlePress ? (
				<Pressable onPress={onTitlePress} className="flex-row items-center gap-1 self-start" role="link">
					<Text size="lg" className="font-semibold">
						{title}
					</Text>
					<Icon as={ChevronRight} size={18} className="text-foreground-muted" />
				</Pressable>
			) : (
				<Text size="lg" className="font-semibold">
					{title}
				</Text>
			)}
			<FlatList
				horizontal
				data={items}
				keyExtractor={keyOf}
				renderItem={({ item }) => renderItem(item, coverWidth)}
				ItemSeparatorComponent={() => <View style={{ width: gap }} />}
				showsHorizontalScrollIndicator={false}
			/>
		</View>
	)
}
