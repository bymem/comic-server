import { Image } from 'expo-image'
import { useContext, useEffect, useRef } from 'react'
import { FlatList, useWindowDimensions, View } from 'react-native'

import { TVFocusArea } from '~/components/TVFocusArea'
import type { PageDto } from '~/api/generated'
import { Text } from '~/components/ui'
import { FocusOverlay, Pressable, TVFocusedContext } from '~/components/ui/pressable'
import { TVFirstFocus } from '~/lib/tvFirstFocus'
import { tv } from '~/lib/tvScale'
import { cn } from '~/lib/utils'
import { imageSource } from '~/lib/server'

/** Every thumbnail takes the same room, so the list can jump straight to a page without measuring. */
const thumbWidth = tv(56)
const thumbHeight = tv(84)
const gap = tv(10)
const itemWidth = thumbWidth + gap

type Props = {
	pages: PageDto[]
	/** The page on screen (1-based): shown bigger and kept in the middle. */
	page: number
	rtl: boolean
	/** Following a scrubber: jump straight to the page instead of gliding, to keep up with the finger. */
	scrubbing?: boolean
	onPick: (page: number) => void
}

/**
 * The reader's page strip: small page images in a row, the current one raised and bigger. Uses the
 * server's small page images (200 px WebP), loaded only as they scroll into view.
 */
export function PageStrip({ pages, page, rtl, scrubbing = false, onPick }: Props) {
	const list = useRef<FlatList<PageDto>>(null)
	const { width } = useWindowDimensions()
	// Padding of half the screen each side: any page, the first and last too, can sit in the middle,
	// and then page n is centred at an offset of exactly (n - 1) × itemWidth
	const side = Math.max(gap, (width - itemWidth) / 2)

	// Keep the current page in the middle; not animated on the first show, so it opens in place
	const first = useRef(true)
	useEffect(() => {
		list.current?.scrollToOffset({ offset: (page - 1) * itemWidth, animated: !first.current && !scrubbing })
		first.current = false
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [page])

	return (
		// TV: one focus area the width of the screen, so Down from any top button lands on the strip
		// (on the last thumbnail focused, else the current page's)
		<TVFocusArea>
			<FlatList
				ref={list}
				data={pages}
				horizontal
				// Right-to-left books run from the right, like their pages
				inverted={rtl}
				showsHorizontalScrollIndicator={false}
				keyExtractor={(item) => String(item.number)}
				getItemLayout={(_, index) => ({ length: itemWidth, offset: side + itemWidth * index, index })}
				contentOffset={{ x: (page - 1) * itemWidth, y: 0 }}
				initialNumToRender={12}
				windowSize={5}
				// Room above for the raised current page
				contentContainerStyle={{ paddingHorizontal: side, paddingTop: 22 }}
				style={{ flexGrow: 0 }}
				renderItem={({ item }) => {
					const current = item.number === page
					return (
						// TV: the current page's thumbnail takes the remote's focus when the controls open
					<TVFirstFocus when={current}>
							<Pressable
								tvFocus="self"
								onPress={() => onPick(item.number!)}
								role="button"
								aria-label={`Page ${item.number}`}
								aria-current={current ? 'page' : undefined}
								className="items-center gap-1.5"
								style={{ width: itemWidth, paddingHorizontal: gap / 2 }}
							>
								<Thumb url={item.thumbnailUrl!} number={item.number!} current={current} />
								<Text size="xs" className={cn('text-foreground-muted', current && 'font-semibold text-foreground')} style={{ fontVariant: ['tabular-nums'] }}>
									{item.number}
								</Text>
							</Pressable>
						</TVFirstFocus>
					)
				}}
			/>
		</TVFocusArea>
	)
}

/** One page image; raised when it's the current page, or (TV) when the remote is on it, with the light overlay covers get. */
function Thumb({ url, number, current }: { url: string; number: number; current: boolean }) {
	const focused = useContext(TVFocusedContext)
	const raised = current || focused
	return (
		<View
			className={cn('overflow-hidden rounded-lg bg-background-surface', current && 'border-2 border-foreground')}
			style={{ width: thumbWidth, height: thumbHeight, transform: [{ scale: raised ? 1.25 : 1 }, { translateY: raised ? -8 : 0 }] }}
		>
			<Image source={imageSource(url)} contentFit="cover" style={{ flex: 1 }} recyclingKey={String(number)} />
			{focused && <FocusOverlay />}
		</View>
	)
}
