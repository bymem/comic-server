import { Image } from 'expo-image'
import { type Ref, useEffect, useImperativeHandle, useRef } from 'react'
import { Platform, useWindowDimensions, View } from 'react-native'
import { GestureDetector, usePanGesture, usePinchGesture, useSimultaneousGestures, useTapGesture } from 'react-native-gesture-handler'
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated'
import { scheduleOnRN } from 'react-native-worklets'

import type { PageDto, PageFit } from '~/api/generated'
import { spreadSize } from '~/components/reader/layout'

export type PagedHandle = {
	/** Scrolls on within a page that is larger than the screen, else turns the page. */
	next: () => void
	previous: () => void
}

type Props = {
	ref: Ref<PagedHandle>
	/** The page, or the two pages of a spread, shown now. */
	pages: PageDto[]
	fit: PageFit
	rtl: boolean
	/** Arrived by paging back: start at the end of the page (bottom / far side) instead of the start. */
	fromEnd: boolean
	onNext: () => void
	onPrevious: () => void
	onToggleBars: () => void
	onInteraction: () => void
}

const maxZoom = 5
const doubleTapZoom = 2.5
const doubleTapMs = 300

/**
 * One page or spread (spec 4.3). Tap the sides to turn (mirrored for right to left), tap the middle for the
 * bars, double-tap the middle or pinch to zoom, drag to move around a zoomed or oversized page, swipe to turn.
 * Web: ctrl + wheel (trackpad pinch) zooms, the wheel scrolls an oversized page.
 * The parent re-mounts this per spread, so zoom and position start fresh on every page.
 */
export function PagedView({ ref, pages, fit, rtl, fromEnd, onNext, onPrevious, onToggleBars, onInteraction }: Props) {
	const screen = useWindowDimensions()
	const size = spreadSize(pages, fit, screen)

	// How far the content may move from centre at a zoom level (0 = it fits)
	const bounds = (zoom: number) => {
		'worklet'
		return {
			x: Math.max(0, (size.width * zoom - screen.width) / 2),
			y: Math.max(0, (size.height * zoom - screen.height) / 2),
		}
	}
	const clamp = (value: number, limit: number) => {
		'worklet'
		return Math.min(limit, Math.max(-limit, value))
	}

	// Oversized pages start at their beginning: the top (fit width), or the side reading starts from (fit height)
	const start = bounds(1)
	const startX = (rtl !== fromEnd ? -1 : 1) * start.x
	const startY = (fromEnd ? -1 : 1) * start.y

	const scale = useSharedValue(1)
	const x = useSharedValue(startX)
	const y = useSharedValue(startY)
	const from = useSharedValue({ scale: 1, x: startX, y: startY })

	const animatedStyle = useAnimatedStyle(() => ({
		transform: [{ translateX: x.value }, { translateY: y.value }, { scale: scale.value }],
	}))

	/** Zooms to `zoom` keeping the point (screen coordinates) under the finger/cursor where it is. */
	const zoomAt = (zoom: number, focusX: number, focusY: number, base: { scale: number; x: number; y: number }, animate: boolean) => {
		'worklet'
		const next = Math.min(maxZoom, Math.max(1, zoom))
		const fx = focusX - screen.width / 2
		const fy = focusY - screen.height / 2
		const limit = bounds(next)
		const nx = clamp(fx - ((fx - base.x) * next) / base.scale, limit.x)
		const ny = clamp(fy - ((fy - base.y) * next) / base.scale, limit.y)
		scale.value = animate ? withTiming(next, { duration: 200 }) : next
		x.value = animate ? withTiming(nx, { duration: 200 }) : nx
		y.value = animate ? withTiming(ny, { duration: 200 }) : ny
	}

	const pinch = usePinchGesture({
		onActivate: () => {
			'worklet'
			from.value = { scale: scale.value, x: x.value, y: y.value }
		},
		onUpdate: (event) => {
			'worklet'
			zoomAt(from.value.scale * event.scale, event.focalX, event.focalY, from.value, false)
		},
	})

	const swipe = (left: boolean) => {
		onInteraction()
		if (left !== rtl) {
			onNext()
		} else {
			onPrevious()
		}
	}

	const pan = usePanGesture({
		minDistance: 10,
		onActivate: () => {
			'worklet'
			from.value = { scale: scale.value, x: x.value, y: y.value }
		},
		onUpdate: (event) => {
			'worklet'
			const limit = bounds(scale.value)
			x.value = clamp(from.value.x + event.translationX, limit.x)
			y.value = clamp(from.value.y + event.translationY, limit.y)
		},
		onDeactivate: (event) => {
			'worklet'
			// A sideways swipe turns the page when the page doesn't scroll sideways, or when it was already at
			// the edge the swipe pushes against (oversized/zoomed pages: slide across first, then swipe on)
			const horizontal = Math.abs(event.translationX) > 50 && Math.abs(event.translationX) > Math.abs(event.translationY)
			const limit = bounds(scale.value).x
			const swipedLeft = event.translationX < 0
			const atEdge = limit === 0 || (swipedLeft ? from.value.x <= -limit + 1 : from.value.x >= limit - 1)
			if (horizontal && atEdge) {
				scheduleOnRN(swipe, swipedLeft)
			}
		},
	})

	// Taps: sides turn at once; the middle waits briefly to tell a single tap (bars) from a double tap (zoom)
	const lastMiddleTap = useRef(0)
	const barsTimer = useRef<ReturnType<typeof setTimeout>>(undefined)
	const onTap = (tapX: number, tapY: number) => {
		onInteraction()
		const fraction = tapX / screen.width
		if (fraction > 0.3 && fraction < 0.7) {
			const now = Date.now()
			if (now - lastMiddleTap.current < doubleTapMs) {
				clearTimeout(barsTimer.current)
				lastMiddleTap.current = 0
				const zoomed = scale.value > 1.05
				zoomAt(zoomed ? 1 : doubleTapZoom, tapX, tapY, { scale: scale.value, x: x.value, y: y.value }, true)
			} else {
				lastMiddleTap.current = now
				barsTimer.current = setTimeout(onToggleBars, doubleTapMs)
			}
			return
		}
		if (fraction >= 0.7 !== rtl) {
			handle.next()
		} else {
			handle.previous()
		}
	}
	useEffect(() => () => clearTimeout(barsTimer.current), [])

	const tap = useTapGesture({
		runOnJS: true,
		maxDistance: 10,
		onActivate: (event) => onTap(event.x, event.y),
	})

	const gesture = useSimultaneousGestures(pinch, pan, tap)

	/** Moves through an oversized page by 90 % of the screen; false when already at its end. */
	const scrollWithin = (forward: boolean): boolean => {
		if (scale.value > 1.05) {
			return false
		}
		const limit = bounds(1)
		if (limit.y > 0) {
			const target = clamp(y.value + (forward ? -1 : 1) * screen.height * 0.9, limit.y)
			if (Math.abs(target - y.value) < 1) {
				return false
			}
			y.value = withTiming(target, { duration: 200 })
			return true
		}
		if (limit.x > 0) {
			// Left to right reads towards the left edge of the content (negative x), right to left the other way
			const direction = (forward ? -1 : 1) * (rtl ? -1 : 1)
			const target = clamp(x.value + direction * screen.width * 0.9, limit.x)
			if (Math.abs(target - x.value) < 1) {
				return false
			}
			x.value = withTiming(target, { duration: 200 })
			return true
		}
		return false
	}

	const handle: PagedHandle = {
		next: () => {
			if (!scrollWithin(true)) {
				onNext()
			}
		},
		previous: () => {
			if (!scrollWithin(false)) {
				onPrevious()
			}
		},
	}
	useImperativeHandle(ref, () => handle)

	// Web: trackpad pinch (ctrl + wheel) zooms at the cursor; the wheel scrolls oversized or zoomed pages
	useEffect(() => {
		if (Platform.OS !== 'web') {
			return
		}
		const onWheel = (event: WheelEvent) => {
			if (event.ctrlKey) {
				event.preventDefault()
				zoomAt(scale.value * Math.exp(-event.deltaY * 0.01), event.clientX, event.clientY, { scale: scale.value, x: x.value, y: y.value }, false)
				return
			}
			const limit = bounds(scale.value)
			if (limit.x > 0 || limit.y > 0) {
				event.preventDefault()
				x.value = clamp(x.value - event.deltaX, limit.x)
				y.value = clamp(y.value - event.deltaY, limit.y)
			}
		}
		window.addEventListener('wheel', onWheel, { passive: false })
		return () => window.removeEventListener('wheel', onWheel)
	})

	return (
		<GestureDetector gesture={gesture}>
			<View className="flex-1 items-center justify-center overflow-hidden">
				{/* No pointer events on the images: on the web, dragging an <img> would start a native image drag */}
				<Animated.View
					pointerEvents="none"
					style={[{ width: size.width, height: size.height, flexDirection: rtl ? 'row-reverse' : 'row' }, animatedStyle]}
				>
					{pages.map((page, index) => (
						<Image
							key={page.number}
							source={{ uri: page.url! }}
							contentFit="fill"
							transition={0}
							cachePolicy="memory-disk"
							style={{ width: size.pageWidths[index], height: size.height }}
							accessibilityLabel={`Page ${page.number}`}
							accessibilityIgnoresInvertColors
						/>
					))}
				</Animated.View>
			</View>
		</GestureDetector>
	)
}
