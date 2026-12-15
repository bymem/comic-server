import { Image } from 'expo-image'
import { type Ref, useEffect, useImperativeHandle, useLayoutEffect, useRef } from 'react'
import { Platform, TVEventControl, useWindowDimensions, View } from 'react-native'
import { GestureDetector, usePanGesture, usePinchGesture, useSimultaneousGestures, useTapGesture } from 'react-native-gesture-handler'
import Animated, { type SharedValue, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated'
import { scheduleOnRN } from 'react-native-worklets'

import type { PageDto, PageFit } from '~/api/generated'
import { spreadSize } from '~/components/reader/layout'
import { imageSource } from '~/lib/server'

export type PagedHandle = {
	/** Scrolls on within a page that is larger than the screen, else turns the page. */
	next: () => void
	previous: () => void
	/** TV (Play/Pause): zooms the page in to twice its size at the middle, or back to fit. */
	toggleZoom: () => void
	/** TV: a swipe on the remote's touch surface while zoomed in moves the page (translation since the touch began). */
	pan: (state: string, translationX: number, translationY: number) => void
	/** TV (Up/Down): moves down (true) or up a page that is taller than the screen (zoomed in, or fit width). */
	scroll: (down: boolean) => void
}

type Props = {
	ref: Ref<PagedHandle>
	/** Every spread (one or two pages) in reading order, and the one shown now. */
	spreads: PageDto[][]
	index: number
	/** On the end screen: the last page waits behind it. */
	atEnd: boolean
	fit: PageFit
	rtl: boolean
	/** Arrived by paging back: start at the end of the page (bottom / far side) instead of the start. */
	fromEnd: boolean
	onNext: () => void
	onPrevious: () => void
	onToggleBars: () => void
	/** The controls are showing: the page doesn't turn (no swiping; a tap on the sides closes them). */
	barsShown: boolean
	onInteraction: () => void
	/** A panel is open over the reader: taps, swipes and zoom do nothing. */
	locked: boolean
}

const maxZoom = 5
const doubleTapZoom = 2.5
/** TV: Play/Pause zooms to this. */
const remoteZoom = 2
/** TV: how far the page moves per point swiped on the remote's touch surface. */
const remotePanSpeed = 2
/** TV: Up/Down moves a tall page by this share of the screen. */
const remoteScrollShare = 0.4
const doubleTapMs = 300
/** Space between spreads while they slide. */
const slideGap = 24
/** A swipe turns the page past this share of the screen, or on a quick flick. */
const turnShare = 0.2
const flickVelocity = 500

/** Where a spread starts on screen (centre offset): the top or reading side of an oversized page, the end when paged back to. */
function startOffset(size: { width: number; height: number }, screen: { width: number; height: number }, rtl: boolean, fromEnd: boolean) {
	const limitX = Math.max(0, (size.width - screen.width) / 2)
	const limitY = Math.max(0, (size.height - screen.height) / 2)
	return { x: (rtl !== fromEnd ? -1 : 1) * limitX, y: (fromEnd ? -1 : 1) * limitY }
}

/**
 * One page or spread (spec 4.3). Tap the sides to turn (mirrored for right to left), tap the middle for the
 * bars, double-tap the middle or pinch to zoom, drag to move around a zoomed or oversized page. Swiping drags
 * the page sideways with the next or previous one sliding in beside it (from the page's edge when it's zoomed).
 * Web: ctrl + wheel (trackpad pinch) zooms, the wheel scrolls an oversized page.
 * The spreads before and after stay mounted beside the current one, and turning only moves them along, so a
 * page that slid in stays on screen as it is (a fresh image would flash black while it decodes). Zoom and
 * position start fresh on every page.
 */
export function PagedView({ ref, spreads, index, atEnd, fit, rtl, fromEnd, onNext, onPrevious, onToggleBars, barsShown, onInteraction, locked }: Props) {
	const screen = useWindowDimensions()
	const pages = spreads[index]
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
	const { x: startX, y: startY } = startOffset(size, screen, rtl, fromEnd)

	// Spreads sit in a row, each a screen (plus a gap) from the last; right to left books run leftwards.
	// The row is moved so the current spread is on screen.
	const slideDistance = screen.width + slideGap
	const position = (spread: number) => (rtl ? -spread : spread) * slideDistance
	const home = -position(index)
	// Swiping on past the last page leads to the end screen, so there is always somewhere forward
	const hasPrevious = index > 0
	const canSlideLeft = rtl || hasPrevious
	const canSlideRight = !rtl || hasPrevious

	const scale = useSharedValue(1)
	const x = useSharedValue(startX)
	const y = useSharedValue(startY)
	const from = useSharedValue({ scale: 1, x: startX, y: startY })
	// Where the row of spreads is: at `home`, or on the way to a neighbour while swiping
	const slide = useSharedValue(home)
	// A drag's direction, decided on its first move: 0 not yet, 1 sideways (may slide), 2 other
	const direction = useSharedValue(0)

	// TV: zoomed in with Play/Pause; the zoom stays on from page to page until Play/Pause zooms back out
	const remoteZoomed = useRef(false)

	// A new page (or back from the end screen): zoom and position start fresh, the row is brought home.
	// Before paint, so a turned page never shows a frame at the old place.
	const shownKey = pages.map((page) => page.number).join('-')
	useLayoutEffect(() => {
		if (remoteZoomed.current) {
			// Still zoomed in: the page starts at the corner reading starts from (its end when paged back to)
			const limit = bounds(remoteZoom)
			scale.value = remoteZoom
			x.value = (rtl !== fromEnd ? -1 : 1) * limit.x
			y.value = (fromEnd ? -1 : 1) * limit.y
		} else {
			scale.value = 1
			x.value = startX
			y.value = startY
		}
		slide.value = home
		setRemotePan(remoteZoomed.current)
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [shownKey, atEnd, home])

	const slideStyle = useAnimatedStyle(() => ({ transform: [{ translateX: slide.value }] }))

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
		enabled: !locked,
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
		// Off while the controls are up: no turning then
		enabled: !locked && !barsShown,
		minDistance: 10,
		onActivate: () => {
			'worklet'
			from.value = { scale: scale.value, x: x.value, y: y.value }
			direction.value = 0
		},
		onUpdate: (event) => {
			'worklet'
			const limit = bounds(scale.value)
			const wantedX = from.value.x + event.translationX
			x.value = clamp(wantedX, limit.x)
			y.value = clamp(from.value.y + event.translationY, limit.y)
			// (decided once it has moved a little: the first update can come before any movement)
			if (direction.value === 0 && Math.abs(event.translationX) + Math.abs(event.translationY) > 4) {
				direction.value = Math.abs(event.translationX) > Math.abs(event.translationY) ? 1 : 2
			}
			if (direction.value !== 1) {
				return
			}
			// What the page can't move by itself (it fits, or a zoomed page is at its edge) slides the spreads;
			// with nothing on that side (the first page) it only gives a little
			const beyond = wantedX - x.value
			const possible = beyond < 0 ? canSlideRight : canSlideLeft
			slide.value = home + (possible ? beyond : beyond * 0.25)
		},
		onDeactivate: (event) => {
			'worklet'
			const moved = slide.value - home
			const swipedLeft = moved < 0
			const possible = swipedLeft ? canSlideRight : canSlideLeft
			const far = Math.abs(moved) > screen.width * turnShare
			const flicked = Math.abs(moved) > 10 && Math.abs(event.velocityX) > flickVelocity && event.velocityX < 0 === swipedLeft
			if (direction.value === 1 && possible && (far || flicked)) {
				// Slide the rest of the way, then turn: the neighbour that slid in becomes the current spread in place
				slide.value = withTiming(home + (swipedLeft ? -slideDistance : slideDistance), { duration: 200 }, (finished) => {
					if (finished) {
						scheduleOnRN(swipe, swipedLeft)
					}
				})
			} else if (slide.value !== home) {
				slide.value = withTiming(home, { duration: 200 })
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
		// With the controls open, a tap that misses them only closes them
		if (barsShown) {
			onToggleBars()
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
		enabled: !locked,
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

	// TV: where the page was when a swipe on the remote began
	const panStart = useRef({ x: 0, y: 0 })
	// Leaving the reader zoomed in gives the touch surface's swipes back to tvOS
	useEffect(() => () => setRemotePan(false), [])

	const handle: PagedHandle = {
		toggleZoom: () => {
			const zoomIn = scale.value < 1.05
			zoomAt(zoomIn ? remoteZoom : 1, screen.width / 2, screen.height / 2, { scale: scale.value, x: x.value, y: y.value }, true)
			remoteZoomed.current = zoomIn
			setRemotePan(zoomIn)
		},
		scroll: (down) => {
			const limit = bounds(scale.value)
			if (limit.y > 0) {
				y.value = withTiming(clamp(y.value + (down ? -1 : 1) * screen.height * remoteScrollShare, limit.y), { duration: 200 })
			}
		},
		pan: (state, translationX, translationY) => {
			if (scale.value < 1.05) {
				return
			}
			if (state === 'Began') {
				panStart.current = { x: x.value, y: y.value }
				return
			}
			const limit = bounds(scale.value)
			x.value = clamp(panStart.current.x + translationX * remotePanSpeed, limit.x)
			y.value = clamp(panStart.current.y + translationY * remotePanSpeed, limit.y)
		},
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

	const view = (
		<View className="flex-1 overflow-hidden">
			{/* No pointer events on the images: on the web, dragging an <img> would start a native image drag */}
			<Animated.View pointerEvents="none" style={[{ position: 'absolute', top: 0, left: 0, width: screen.width, height: screen.height }, slideStyle]}>
				{/* Keyed by their pages: the same element moves from neighbour to current on a turn */}
				{[index - 1, index, index + 1]
					.filter((spread) => spread >= 0 && spread < spreads.length)
					.map((spread) => (
						<Slot
							key={spreads[spread].map((page) => page.number).join('-')}
							pages={spreads[spread]}
							fit={fit}
							rtl={rtl}
							// The previous spread is entered at its end, the next at its start
							fromEnd={spread === index ? fromEnd : spread < index}
							left={position(spread)}
							current={spread === index}
							scale={scale}
							x={x}
							y={y}
						/>
					))}
			</Animated.View>
		</View>
	)
	// TV: no touch, and tvOS has no pinch (attaching one crashes the app); the remote turns the pages (ImageReader).
	// The page holds the remote's focus (invisibly) while the controls are away: presses go to what's focused,
	// and with nothing focused tvOS takes Menu itself and closes the reader instead of asking it
	if (Platform.isTV) {
		return (
			<View focusable hasTVPreferredFocus={!barsShown} style={{ flex: 1 }}>
				{view}
			</View>
		)
	}
	return <GestureDetector gesture={gesture}>{view}</GestureDetector>
}

/** One or two pages side by side, at the spread's on-screen size. */
function Spread({ pages, size, rtl }: { pages: PageDto[]; size: ReturnType<typeof spreadSize>; rtl: boolean }) {
	return (
		<View style={{ width: size.width, height: size.height, flexDirection: rtl ? 'row-reverse' : 'row' }}>
			{pages.map((page, index) => (
				<Image
					key={page.number}
					source={imageSource(page.url!)}
					contentFit="fill"
					transition={0}
					cachePolicy="memory-disk"
					style={{ width: size.pageWidths[index], height: size.height }}
					accessibilityLabel={`Page ${page.number}`}
					accessibilityIgnoresInvertColors
				/>
			))}
		</View>
	)
}

type SlotProps = {
	pages: PageDto[]
	fit: PageFit
	rtl: boolean
	fromEnd: boolean
	/** Its place in the row of spreads. */
	left: number
	/** The current spread follows the zoom and position; the others wait at their start. */
	current: boolean
	scale: SharedValue<number>
	x: SharedValue<number>
	y: SharedValue<number>
}

/** One spread in the row, a screen wide, centred. */
function Slot({ pages, fit, rtl, fromEnd, left, current, scale, x, y }: SlotProps) {
	const screen = useWindowDimensions()
	const size = spreadSize(pages, fit, screen)
	const start = startOffset(size, screen, rtl, fromEnd)
	const style = useAnimatedStyle(
		() => ({
			transform: current
				? [{ translateX: x.value }, { translateY: y.value }, { scale: scale.value }]
				: [{ translateX: start.x }, { translateY: start.y }, { scale: 1 }],
		}),
		// Only the web needs the dependencies; native tracks the values itself (and warns when given them)
		Platform.OS === 'web' ? [current, start.x, start.y] : undefined,
	)
	return (
		<View className="absolute items-center justify-center overflow-hidden" style={{ left, top: 0, width: screen.width, height: screen.height }}>
			<Animated.View style={style}>
				<Spread pages={pages} size={size} rtl={rtl} />
			</Animated.View>
		</View>
	)
}

/**
 * TV: the remote's touch surface reports swipes as moves only while the page is zoomed in; otherwise
 * swipes stay with tvOS (moving the focus between the controls).
 */
function setRemotePan(on: boolean) {
	if (!Platform.isTV) {
		return
	}
	if (on) {
		TVEventControl.enableTVPanGesture()
	} else {
		TVEventControl.disableTVPanGesture()
	}
}
