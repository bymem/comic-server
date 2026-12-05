import { GripVertical } from 'lucide-react-native'
import type { ReactElement } from 'react'
import { View } from 'react-native'
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler'
import Animated, { type SharedValue, useAnimatedReaction, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated'
import { scheduleOnRN } from 'react-native-worklets'

import { Icon } from '~/components/ui'

type Props<T> = {
	items: T[]
	keyOf: (item: T) => string
	/** Every row has this height, so a row's place follows from its position. */
	rowHeight: number
	renderRow: (item: T) => ReactElement
	/** Called once a drag ends with the order changed. */
	onReorder: (items: T[]) => void
}

/**
 * Rows that can be dragged into a new order by their grip on the right; the other rows slide out of the way.
 * Give it a `key` from the item ids, so it starts over when the items change from outside.
 */
export function ReorderList<T>({ items, keyOf, rowHeight, renderRow, onReorder }: Props<T>) {
	const positions = useSharedValue<Record<string, number>>(Object.fromEntries(items.map((item, index) => [keyOf(item), index])))

	const drop = (final: Record<string, number>) => {
		const ordered = [...items].sort((a, b) => final[keyOf(a)] - final[keyOf(b)])
		if (ordered.some((item, index) => item !== items[index])) {
			onReorder(ordered)
		}
	}

	return (
		<View style={{ height: items.length * rowHeight }}>
			{items.map((item) => (
				<Row key={keyOf(item)} id={keyOf(item)} positions={positions} count={items.length} rowHeight={rowHeight} onDrop={drop}>
					{renderRow(item)}
				</Row>
			))}
		</View>
	)
}

type RowProps = {
	id: string
	positions: SharedValue<Record<string, number>>
	count: number
	rowHeight: number
	onDrop: (positions: Record<string, number>) => void
	children: ReactElement
}

function Row({ id, positions, count, rowHeight, onDrop, children }: RowProps) {
	const top = useSharedValue(positions.value[id] * rowHeight)
	const start = useSharedValue(0)
	const dragging = useSharedValue(false)

	// Rows that aren't dragged slide to their new place
	useAnimatedReaction(
		() => positions.value[id],
		(position, previous) => {
			if (position !== previous && !dragging.value) {
				top.value = withTiming(position * rowHeight, { duration: 150 })
			}
		},
	)

	const pan = usePanGesture({
		minDistance: 0,
		onActivate: () => {
			'worklet'
			dragging.value = true
			start.value = top.value
		},
		onUpdate: (event) => {
			'worklet'
			top.value = Math.min(Math.max(start.value + event.translationY, 0), (count - 1) * rowHeight)
			const to = Math.round(top.value / rowHeight)
			const from = positions.value[id]
			if (to !== from) {
				// Swap with the row that holds the new place
				const next = { ...positions.value }
				for (const key of Object.keys(next)) {
					if (next[key] === to) {
						next[key] = from
					}
				}
				next[id] = to
				positions.value = next
			}
		},
		onDeactivate: () => {
			'worklet'
			dragging.value = false
			top.value = withTiming(positions.value[id] * rowHeight, { duration: 150 })
			scheduleOnRN(onDrop, positions.value)
		},
	})

	const style = useAnimatedStyle(() => ({
		top: top.value,
		zIndex: dragging.value ? 1 : 0,
		opacity: dragging.value ? 0.85 : 1,
	}))

	return (
		<Animated.View style={[{ position: 'absolute', left: 0, right: 0, height: rowHeight, flexDirection: 'row', alignItems: 'center' }, style]}>
			<View className="flex-1">{children}</View>
			<GestureDetector gesture={pan}>
				<View className="h-full w-12 items-center justify-center web:cursor-grab" aria-label="Drag to reorder">
					<Icon as={GripVertical} size={20} className="text-foreground-muted" />
				</View>
			</GestureDetector>
		</Animated.View>
	)
}
