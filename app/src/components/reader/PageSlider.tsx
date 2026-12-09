import { useColorScheme } from 'nativewind'
import { type ComponentRef, useRef, useState } from 'react'
import { type GestureResponderEvent, View } from 'react-native'

import { Text } from '~/components/ui'
import { cn } from '~/lib/utils'

type Props = {
	page: number
	pageCount: number
	rtl: boolean
	onChange: (page: number) => void
	/** What the counter shows; default "page / pages". */
	format?: (page: number) => string
	/** The page being dragged to while dragging, then null (e.g. to move a page strip along). */
	onScrub?: (page: number | null) => void
	/** On a dark bar whatever the theme (the e-book reader, until it follows the theme too). */
	onDark?: boolean
	/** The counter beside the bar; off where the page number is shown elsewhere (the comic reader). */
	counter?: boolean
}

/**
 * Position slider: tap or drag to a page. Shows the target page while dragging and only jumps on release,
 * so dragging across a book doesn't load every page. Right-to-left books fill from the right.
 */
export function PageSlider({ page, pageCount, rtl, onChange, onScrub, format, counter = true, onDark = false }: Props) {
	const dark = useColorScheme().colorScheme === 'dark' || onDark
	const track = useRef<ComponentRef<typeof View>>(null)
	const box = useRef({ x: 0, width: 1 })
	const [dragPage, setDrag] = useState<number | null>(null)
	const setDragPage = (target: number | null) => {
		setDrag(target)
		onScrub?.(target)
	}

	const pageAt = (event: GestureResponderEvent) => {
		const fraction = Math.min(1, Math.max(0, (event.nativeEvent.pageX - box.current.x) / box.current.width))
		return Math.min(pageCount, Math.max(1, Math.round((rtl ? 1 - fraction : fraction) * (pageCount - 1)) + 1))
	}

	const shown = dragPage ?? page
	const filled = pageCount > 1 ? (shown - 1) / (pageCount - 1) : 1

	return (
		<View className="flex-row items-center gap-3">
			{counter && (
				<Text size="sm" className={cn('w-16 text-center', onDark && 'text-white')} style={{ fontVariant: ['tabular-nums'] }}>
					{format ? format(shown) : `${shown} / ${pageCount}`}
				</Text>
			)}
			<View
				ref={track}
				className="h-10 flex-1 justify-center"
				role="slider"
				aria-label="Page"
				aria-valuemin={1}
				aria-valuemax={pageCount}
				aria-valuenow={shown}
				onStartShouldSetResponder={() => true}
				onMoveShouldSetResponder={() => true}
				onResponderGrant={(event) => {
					const pageX = event.nativeEvent.pageX
					// Measure on each grab: the bar can move (rotation, window resize)
					track.current?.measureInWindow((x, _y, width) => {
						box.current = { x, width: Math.max(1, width) }
						setDragPage(pageAt({ nativeEvent: { pageX } } as GestureResponderEvent))
					})
				}}
				onResponderMove={(event) => setDragPage(pageAt(event))}
				onResponderRelease={(event) => {
					onChange(pageAt(event))
					setDragPage(null)
				}}
				onResponderTerminate={() => setDragPage(null)}
			>
				<View
					className="h-1 overflow-hidden rounded-full"
					style={{ flexDirection: rtl ? 'row-reverse' : 'row', backgroundColor: dark ? 'rgba(255, 255, 255, 0.3)' : 'rgba(0, 0, 0, 0.2)' }}
				>
					<View className="h-full rounded-full" style={{ width: `${filled * 100}%`, backgroundColor: dark ? '#ffffff' : '#000000' }} />
				</View>
			</View>
		</View>
	)
}
