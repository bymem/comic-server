import { FlashList } from '@shopify/flash-list'
import { type ReactElement, useState } from 'react'
import { ActivityIndicator, Platform, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { Backdrop, CompactBar, desktopBarHeight, Glow, tvBarHeight, PageCover, PageHeaderContext, usePageChrome } from '~/components/PageChrome'
import { useDesktopLayout } from '~/lib/useDesktopLayout'
import { useGrid } from '~/lib/useGrid'
import { TVFirstFocus } from '~/lib/tvFirstFocus'
import { useSidebarInset } from '~/stores/sidebar'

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
	/** A cover URL: shown blurred behind the top of the page instead of the accent glow. */
	backdrop?: string | null
	/** A cover behind the whole page (a series), instead of the backdrop or glow. */
	cover?: string | null
	/** One item per row (the desktop table view) instead of the grid's columns. */
	table?: boolean
}

/**
 * A page that is one big recycling cover grid (FlashList), loading the next page as you near the end.
 * Smooth with thousands of items, since only visible cells are rendered.
 */
export function CoverGrid<T>({ items, renderItem, keyOf, header, empty, isLoading, hasNextPage, isFetchingNextPage, fetchNextPage, refreshing, onRefresh, fullWidth, backdrop, cover, table }: Props<T>) {
	const grid = useGrid()
	const { padding, gap } = grid
	const columns = table ? 1 : grid.columns
	const insets = useSafeAreaInsets()
	const desktop = useDesktopLayout()
	const inset = useSidebarInset()
	const chrome = usePageChrome()
	// TV: the first cover takes the remote's focus only as the page opens. The grid reuses its cells while
	// scrolling, and a reused cell that became the first cover again would pull the focus back to it
	const [opening, setOpening] = useState(true)

	return (
		<PageHeaderContext.Provider value={chrome.setHeader}>
			<View className="flex-1 bg-background">
				{/* Behind the list, fixed while the grid scrolls over it; toned down on desktop, which shows the cover as a card */}
				{cover ? <PageCover url={cover} scrollY={chrome.scrollY} dim={desktop} /> : backdrop ? <Backdrop url={backdrop} /> : <Glow />}
				<FlashList
					ref={chrome.scrollRef as never}
					onScroll={(event) => {
						chrome.onScroll(event)
						if (opening) {
							setOpening(false)
						}
					}}
					scrollEventThrottle={32}
					// New column count = new layout
					key={columns}
					data={items}
					numColumns={columns}
					keyExtractor={keyOf}
					// Table rows sit right under each other (their own border divides them)
					renderItem={({ item, index }) => (
						<View style={table ? { paddingHorizontal: gap / 2 } : { padding: gap / 2 }}>
							{/* TV: the page opens with the remote on the first cover */}
							<TVFirstFocus when={opening && index === 0}>{renderItem(item)}</TVFirstFocus>
						</View>
					)}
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
					contentContainerStyle={{
						padding: padding - gap / 2,
						// Desktop: below the top bar and clear of the floating sidebar (the background runs under both)
						paddingTop: (desktop ? desktopBarHeight : Platform.isTV ? tvBarHeight : insets.top) + padding - gap / 2,
						paddingLeft: inset + padding - gap / 2,
						// Phones: room below the grid for the floating tab bar
						paddingBottom: desktop ? padding : insets.bottom + 88,
					}}
				/>
				<CompactBar store={chrome.store} visible={chrome.compact} scrollY={chrome.scrollY} />
			</View>
		</PageHeaderContext.Provider>
	)
}
