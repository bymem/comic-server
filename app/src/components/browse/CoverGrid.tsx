import { FlashList } from '@shopify/flash-list'
import type { ReactElement } from 'react'
import { ActivityIndicator, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { useGrid } from '~/lib/useGrid'

type Props<T> = {
	items: T[]
	renderItem: (item: T) => ReactElement
	keyOf: (item: T) => string
	/** Everything above the grid (page header, sort, details). */
	header: ReactElement
	/** Shown instead of the grid when there are no items (after loading). */
	empty?: ReactElement
	isLoading: boolean
	hasNextPage: boolean
	isFetchingNextPage: boolean
	fetchNextPage: () => void
	refreshing: boolean
	onRefresh: () => void
	/** Items that take a whole row (group headings). */
	fullWidth?: (item: T) => boolean
}

/**
 * A page that is one big recycling cover grid (FlashList), loading the next page as you near the end.
 * Smooth with thousands of items, since only visible cells are rendered.
 */
export function CoverGrid<T>({ items, renderItem, keyOf, header, empty, isLoading, hasNextPage, isFetchingNextPage, fetchNextPage, refreshing, onRefresh, fullWidth }: Props<T>) {
	const { columns, padding, gap } = useGrid()
	const insets = useSafeAreaInsets()

	return (
		<View className="flex-1 bg-background">
			<FlashList
				// New column count = new layout
				key={columns}
				data={items}
				numColumns={columns}
				keyExtractor={keyOf}
				renderItem={({ item }) => <View style={{ padding: gap / 2 }}>{renderItem(item)}</View>}
				overrideItemLayout={
					fullWidth
						? (layout, item) => {
								if (fullWidth(item)) {
									layout.span = columns
								}
							}
						: undefined
				}
				getItemType={fullWidth ? (item) => (fullWidth(item) ? 'heading' : 'cover') : undefined}
				ListHeaderComponent={<View style={{ paddingHorizontal: gap / 2, paddingBottom: gap }}>{header}</View>}
				ListEmptyComponent={isLoading ? <ActivityIndicator className="p-6" /> : (empty ?? null)}
				ListFooterComponent={isFetchingNextPage ? <ActivityIndicator className="p-6" /> : null}
				onEndReached={() => hasNextPage && !isFetchingNextPage && fetchNextPage()}
				onEndReachedThreshold={1.5}
				refreshing={refreshing}
				onRefresh={onRefresh}
				contentContainerStyle={{ padding: padding - gap / 2, paddingTop: insets.top + padding - gap / 2 }}
			/>
		</View>
	)
}
