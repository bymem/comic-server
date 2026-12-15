import { ChevronLeft, ChevronRight } from 'lucide-react-native'
import { type ReactElement, useRef, useState } from 'react'
import { FlatList, View, useWindowDimensions } from 'react-native'

import { TVFocusArea } from '~/components/TVFocusArea'
import { Icon, Text } from '~/components/ui'
import { useDesktopLayout } from '~/lib/useDesktopLayout'
import { useGrid } from '~/lib/useGrid'
import { cn } from '~/lib/utils'
import { Pressable } from '~/components/ui/pressable'

type Props<T> = {
	title: string
	/** Opens the whole list: shows a "See all" link. */
	onTitlePress?: () => void
	items: T[]
	keyOf: (item: T) => string
	renderItem: (item: T, width: number) => ReactElement
}

/** Phones: how many covers a row shows; the part after the point peeks in from the edge, so it reads as "more this way". */
const phoneVisible = 2.15

/**
 * A titled, horizontally scrolling row of covers (Home, Search). On phones and tablets the row runs to the
 * screen's edge (out of the page's padding) and, on phones, shows two covers and a sliver of the next.
 * Elsewhere covers are the grid's size. With a mouse there's no swipe, so arrows by the title scroll it a screen at a time.
 */
export function CoverRow<T>({ title, onTitlePress, items, keyOf, renderItem }: Props<T>) {
	const grid = useGrid()
	const { gap, padding } = grid
	const desktop = useDesktopLayout()
	const { width: screenWidth } = useWindowDimensions()
	const phone = !desktop && grid.columns <= 2
	const coverWidth = phone ? (screenWidth - padding - 2 * gap) / phoneVisible : grid.coverWidth
	// Touch layouts: run to the screen's edge; the first cover still lines up with the page's padding
	const bleed = desktop ? undefined : { marginHorizontal: -padding }
	const list = useRef<FlatList<T>>(null)
	const [scroll, setScroll] = useState({ offset: 0, visible: 0, content: 0 })
	if (items.length === 0) {
		return null
	}

	const canBack = scroll.offset > 1
	const canForward = scroll.offset + scroll.visible < scroll.content - 1
	const page = (direction: 1 | -1) => {
		// A screen's width minus one cover, so the last cover stays in view as a reference
		const step = Math.max(coverWidth + gap, scroll.visible - coverWidth - gap)
		list.current?.scrollToOffset({ offset: Math.max(0, scroll.offset + direction * step), animated: true })
	}

	return (
		<View className="gap-3 desktop:gap-2">
			<View className="flex-row items-center gap-3">
				<Text className="flex-1 text-2xl font-extrabold tablet:text-2xl desktop:text-base desktop:font-bold" numberOfLines={1}>
					{title}
				</Text>
				{onTitlePress && (
					<MoreLink label="See all" ariaLabel={`See all ${title}`} onPress={onTitlePress} />
				)}
				{desktop && (canBack || canForward) && (
					<View className="flex-row gap-1">
						<ArrowButton icon={ChevronLeft} label={`Scroll ${title} back`} disabled={!canBack} onPress={() => page(-1)} />
						<ArrowButton icon={ChevronRight} label={`Scroll ${title} forward`} disabled={!canForward} onPress={() => page(1)} />
					</View>
				)}
			</View>
			{/* TV: one focus area the width of the screen, so Up/Down reach this row from any cover above or below it
			    (landing on the cover last focused here, else the first) */}
			<TVFocusArea>
				<FlatList
					ref={list}
					horizontal
					style={bleed}
					contentContainerStyle={bleed && { paddingHorizontal: padding }}
					data={items}
					keyExtractor={keyOf}
					renderItem={({ item }) => renderItem(item, coverWidth)}
					ItemSeparatorComponent={() => <View style={{ width: gap }} />}
					showsHorizontalScrollIndicator={false}
					onScroll={(event) => {
						const { contentOffset, layoutMeasurement, contentSize } = event.nativeEvent
						setScroll({ offset: contentOffset.x, visible: layoutMeasurement.width, content: contentSize.width })
					}}
					onLayout={(event) => {
						const visible = event.nativeEvent.layout.width
						setScroll((current) => ({ ...current, visible }))
					}}
					onContentSizeChange={(content) => setScroll((current) => ({ ...current, content }))}
					scrollEventThrottle={100}
				/>
			</TVFocusArea>
		</View>
	)
}

/** A small grey "label ›" link next to a heading, e.g. a row's "See all". */
export function MoreLink({ label, ariaLabel, onPress }: { label: string; ariaLabel?: string; onPress: () => void }) {
	return (
		<Pressable onPress={onPress} role="link" aria-label={ariaLabel ?? label} className="flex-row items-center gap-0.5 web:hover:opacity-80">
			<Text size="sm" className="text-foreground-muted">
				{label}
			</Text>
			<Icon as={ChevronRight} size={16} className="text-foreground-muted" />
		</Pressable>
	)
}

function ArrowButton({ icon, label, disabled, onPress }: { icon: typeof ChevronLeft; label: string; disabled: boolean; onPress: () => void }) {
	return (
		<Pressable
			onPress={onPress}
			disabled={disabled}
			aria-label={label}
			// The toolbar's small square-cornered buttons (only shown with a mouse)
			className={cn('squircle h-7 w-7 items-center justify-center rounded-md border border-edge', disabled ? 'opacity-30' : 'web:hover:bg-background-surface')}
		>
			<Icon as={icon} size={15} className="text-foreground" />
		</Pressable>
	)
}
