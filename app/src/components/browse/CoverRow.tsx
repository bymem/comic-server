import type { ReactElement } from 'react'
import { FlatList, View } from 'react-native'

import { Text } from '~/components/ui'
import { useGrid } from '~/lib/useGrid'

type Props<T> = {
	title: string
	items: T[]
	keyOf: (item: T) => string
	renderItem: (item: T, width: number) => ReactElement
}

/** A titled, horizontally scrolling row of covers (Home, Search). Covers are the grid's size. */
export function CoverRow<T>({ title, items, keyOf, renderItem }: Props<T>) {
	const { coverWidth, gap } = useGrid()
	if (items.length === 0) {
		return null
	}

	return (
		<View className="gap-2">
			<Text size="lg" className="font-semibold">
				{title}
			</Text>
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
