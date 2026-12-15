import { Image } from 'expo-image'
import { type ReactElement, type Ref, useEffect, useImperativeHandle, useMemo, useRef } from 'react'
import { FlatList, Platform, Pressable, useWindowDimensions, View } from 'react-native'

import type { PageDto } from '~/api/generated'
import { imageSource } from '~/lib/server'

export type VerticalHandle = {
	next: () => void
	previous: () => void
	goTo: (page: number) => void
	/** TV (Up/Down tapped): a short smooth step down (true) or up. */
	step: (down: boolean) => void
	/** TV (Up/Down held): scrolls slowly down (1) or up (-1) until called with 0. */
	glide: (direction: -1 | 0 | 1) => void
}

type Props = {
	ref: Ref<VerticalHandle>
	pages: PageDto[]
	startPage: number
	onPageChange: (page: number) => void
	onToggleBars: () => void
	onInteraction: () => void
	/** A panel is open over the reader: a tap doesn't toggle the controls. */
	locked: boolean
	/** TV: the controls are up (the list then gives the remote's focus to them). */
	barsShown: boolean
	/** Shown below the last page (end of book / next book). */
	footer: ReactElement
}

/** Pages wider than this aren't scaled up further on big screens (webtoon strips are made for phones). */
const maxWidth = 900
/** TV: a tapped Up/Down moves this share of the screen. */
const stepShare = 0.33
/** TV: a held Up/Down scrolls this many points a second. */
const glideSpeed = 400

/**
 * All pages below each other, scrolling (webtoons, spec 4.3). Page heights are known from the page sizes,
 * so the list never jumps while images load, and jumping to a page is exact.
 * The current page is the one crossing 30 % of the screen height.
 */
export function VerticalView({ ref, pages, startPage, onPageChange, onToggleBars, onInteraction, locked, barsShown, footer }: Props) {
	const screen = useWindowDimensions()
	const list = useRef<FlatList<PageDto>>(null)
	const offset = useRef(0)
	const current = useRef(startPage)
	const width = Math.min(screen.width, maxWidth)

	// Top of every page, plus the total height at the end
	const offsets = useMemo(() => {
		const tops = [0]
		for (const page of pages) {
			tops.push(tops[tops.length - 1] + (width * (page.height ?? 1)) / (page.width ?? 1))
		}
		return tops
	}, [pages, width])

	const scrollTo = (y: number, animated: boolean) => list.current?.scrollToOffset({ offset: Math.max(0, y), animated })

	// TV: a held Up/Down moves the list a little every frame, from where it is, until let go (or an end)
	const glideFrame = useRef(0)
	const stopGlide = () => cancelAnimationFrame(glideFrame.current)
	const glide = (direction: -1 | 0 | 1) => {
		stopGlide()
		if (direction === 0) {
			return
		}
		// The pages' bottom edge may reach the bottom of the screen; past it waits the end of the book
		const last = offsets[pages.length]
		let y = offset.current
		let before = performance.now()
		const frame = (now: number) => {
			y = Math.min(last, Math.max(0, y + (direction * glideSpeed * (now - before)) / 1000))
			before = now
			scrollTo(y, false)
			if (y > 0 && y < last) {
				glideFrame.current = requestAnimationFrame(frame)
			}
		}
		glideFrame.current = requestAnimationFrame(frame)
	}
	useEffect(() => stopGlide, [])

	useImperativeHandle(ref, () => ({
		next: () => scrollTo(offset.current + screen.height * 0.9, true),
		previous: () => scrollTo(offset.current - screen.height * 0.9, true),
		goTo: (page: number) => scrollTo(offsets[page - 1], false),
		step: (down: boolean) => scrollTo(offset.current + (down ? 1 : -1) * screen.height * stepShare, true),
		glide,
	}))

	const onScroll = (y: number, contentHeight: number) => {
		offset.current = y
		onInteraction()
		// At the very end the last page counts as reached, even when it is shorter than the screen
		const atEnd = y + screen.height >= contentHeight - 2
		const mark = y + screen.height * 0.3
		let page = 1
		while (page < pages.length && offsets[page] <= mark) {
			page++
		}
		if (atEnd) {
			page = pages.length
		}
		if (page !== current.current) {
			current.current = page
			onPageChange(page)
		}
	}

	const content = (
		<FlatList
			ref={list}
			data={pages}
			keyExtractor={(page) => String(page.number)}
			getItemLayout={(_data, index) => ({ length: offsets[index + 1] - offsets[index], offset: offsets[index], index })}
			initialScrollIndex={startPage - 1}
			initialNumToRender={3}
			windowSize={5}
			onScroll={(event) => onScroll(event.nativeEvent.contentOffset.y, event.nativeEvent.contentSize.height)}
			scrollEventThrottle={100}
			contentContainerStyle={{ alignItems: 'center' }}
			renderItem={({ item, index }) => {
				// pointerEvents none: on the web, dragging an <img> would start a native image drag
				const image = (
					<Image
						pointerEvents="none"
						source={imageSource(item.url!)}
						contentFit="fill"
						transition={0}
						cachePolicy="memory-disk"
						style={{ width, height: offsets[index + 1] - offsets[index] }}
						accessibilityIgnoresInvertColors
					/>
				)
				// TV: the remote's centre button shows the controls (ImageReader); a page that also took the
				// press would toggle them a second time, straight back off
				if (Platform.isTV) {
					return image
				}
				return (
					<Pressable onPress={onToggleBars} disabled={locked} aria-label={`Page ${item.number}`}>
						{image}
					</Pressable>
				)
			}}
			ListFooterComponent={footer}
		/>
	)
	// TV: the reader holds the remote's focus (invisibly) while the controls are away, so presses reach it
	// and Menu isn't taken by tvOS (the same as the paged view)
	if (Platform.isTV) {
		return (
			<View focusable hasTVPreferredFocus={!barsShown} style={{ flex: 1 }}>
				{content}
			</View>
		)
	}
	return content
}
