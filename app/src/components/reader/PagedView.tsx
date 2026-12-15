import { Image } from 'expo-image'
import { type Ref, useEffect, useImperativeHandle, useLayoutEffect, useRef } from 'react'
import { Platform, TVEventControl, useWindowDimensions, View } from 'react-native'
import { GestureDetector, usePanGesture, usePinchGesture, useSimultaneousGestures, useTapGesture } from 'react-native-gesture-handler'
import Animated, { type SharedValue, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { scheduleOnRN } from 'react-native-worklets'

import type { PageDto, PageFit, PanelDto } from '~/api/generated'
import { spreadSize } from '~/components/reader/layout'
import { imageSource } from '~/lib/server'

export type PagedHandle = {
	/** Goes to the next panel (panel by panel), or scrolls on within a page larger than the screen, else turns the page. */
	next: () => void
	previous: () => void
	/** TV (Play/Pause): zooms the page in to twice its size at the middle, or back to fit; panel by panel, the whole page and back to the panel. */
	toggleZoom: () => void
	/** TV: a swipe on the remote's touch surface while zoomed in moves the page (translation since the touch began). */
	pan: (state: string, translationX: number, translationY: number) => void
	/** TV (Up/Down): moves down (true) or up a page that is taller than the screen (zoomed in, or fit width); nothing panel by panel. */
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
	/** Panel by panel: the shown page's panels in reading order (none: the page is read whole). */
	panels?: PanelDto[]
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
/** A panel fills this share of the screen, so its edges stay in view. */
const panelFill = 0.94
/** Small panels are zoomed no further than this (more only shows the print's dots). */
const maxPanelZoom = 3
/** Gliding from one panel to the next. */
const panelMs = 300

/**
 * The room the pages get: the window below the status bar. Where the app draws under it (the iPhone's home
 * screen app, the native app) the clock and battery would otherwise cover the top of the page; elsewhere `top` is 0.
 * Everything in the view (sizes, zoom, panels, gestures) works in this area.
 */
function useReaderArea() {
	const window = useWindowDimensions()
	const top = useSafeAreaInsets().top
	return { width: window.width, height: window.height - top, top }
}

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
 * Panel by panel, pinching and dragging move freely around the page; a flick or a tap on a side goes to the next panel.
 * The spreads before and after stay mounted beside the current one, and turning only moves them along, so a
 * page that slid in stays on screen as it is (a fresh image would flash black while it decodes). Zoom and
 * position start fresh on every page.
 */
export function PagedView({ ref, spreads, index, atEnd, fit, rtl, fromEnd, onNext, onPrevious, onToggleBars, barsShown, onInteraction, locked, panels }: Props) {
	const screen = useReaderArea()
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
	// (not panel by panel: each panel sets its own zoom)
	const remoteZoomed = useRef(false)

	// Panel by panel: the panel shown (-1: none yet, the whole page)
	const hasPanels = !!panels && panels.length > 0
	const panel = useRef(-1)

	/**
	 * The zoom and place that fill the screen with a panel of the page, centred: a panel at the page's edge is
	 * centred too, with the background beyond the page around it.
	 */
	const panelView = (rect: PanelDto) => {
		const fits = Math.min(screen.width / ((rect.width ?? 1) * size.width), screen.height / ((rect.height ?? 1) * size.height))
		const zoom = Math.min(maxPanelZoom, Math.max(1, fits * panelFill))
		// The panel's centre, from the page's centre
		const centreX = ((rect.x ?? 0) + (rect.width ?? 1) / 2 - 0.5) * size.width
		const centreY = ((rect.y ?? 0) + (rect.height ?? 1) / 2 - 0.5) * size.height
		return { zoom, x: -centreX * zoom, y: -centreY * zoom }
	}

	/** Zooms to a panel (-1: the whole page), gliding there or at once. */
	const showPanel = (number: number, animate: boolean) => {
		panel.current = number
		const view = number >= 0 && panels?.[number] ? panelView(panels[number]) : { zoom: 1, x: startX, y: startY }
		const to = (value: number) => (animate ? withTiming(value, { duration: panelMs }) : value)
		scale.value = to(view.zoom)
		x.value = to(view.x)
		y.value = to(view.y)
	}

	// A new page (or back from the end screen): zoom and position start fresh, the row is brought home;
	// panel by panel starts zoomed into the first panel (the last when paged back to).
	// Before paint, so a turned page never shows a frame at the old place.
	// Panels that arrive while the page is shown (still being found) are glided into.
	const shownKey = pages.map((page) => page.number).join('-')
	const lastShown = useRef('')
	const panelCount = panels?.length ?? 0
	useLayoutEffect(() => {
		const turned = lastShown.current !== `${shownKey}-${atEnd}-${home}`
		lastShown.current = `${shownKey}-${atEnd}-${home}`
		slide.value = home
		if (panelCount > 0) {
			remoteZoomed.current = false
			setRemotePan(false)
			showPanel(fromEnd && turned ? panelCount - 1 : 0, !turned)
			return
		}
		panel.current = -1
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
		setRemotePan(remoteZoomed.current)
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [shownKey, atEnd, home, panelCount])

	const slideStyle = useAnimatedStyle(() => ({ transform: [{ translateX: slide.value }] }))

	/** Zooms to `zoom` keeping the point (screen coordinates) under the finger/cursor where it is. */
	const zoomAt = (zoom: number, focusX: number, focusY: number, base: { scale: number; x: number; y: number }, animate: boolean) => {
		'worklet'
		const next = Math.min(maxZoom, Math.max(1, zoom))
		const fx = focusX - screen.width / 2
		const fy = focusY - screen.height / 2
		// Panel by panel, a pinch zooms from where the panel put the page without snapping it to the page's edges
		const loose = hasPanels && !animate
		const limit = bounds(next)
		const wantedX = fx - ((fx - base.x) * next) / base.scale
		const wantedY = fy - ((fy - base.y) * next) / base.scale
		const nx = loose ? wantedX : clamp(wantedX, limit.x)
		const ny = loose ? wantedY : clamp(wantedY, limit.y)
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

	const panelSwipe = (left: boolean) => {
		onInteraction()
		if (left !== rtl) {
			handle.next()
		} else {
			handle.previous()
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
			// (decided once it has moved a little: the first update can come before any movement). A swipe counts as
			// sideways unless it is clearly up or down: on a big screen a thumb's swipe is rarely level
			if (direction.value === 0 && Math.abs(event.translationX) + Math.abs(event.translationY) > 4) {
				direction.value = Math.abs(event.translationX) * 2 > Math.abs(event.translationY) ? 1 : 2
			}
			if (direction.value === 0) {
				return
			}
			// Panel by panel: dragging moves the page freely, to see past a badly found panel. A panel may be centred
			// beyond the page's normal edges, so the limit stretches to where the drag started; a quick flick
			// sideways goes to the next or previous panel when it ends (below)
			if (hasPanels) {
				const reach = bounds(scale.value)
				const limitX = Math.max(reach.x, Math.abs(from.value.x))
				const limitY = Math.max(reach.y, Math.abs(from.value.y))
				x.value = clamp(from.value.x + event.translationX, limitX)
				y.value = clamp(from.value.y + event.translationY, limitY)
				return
			}
			// A page at normal size moves along the swipe's direction only (a sideways swipe never drifts it up or
			// down); a zoomed page moves freely
			const free = scale.value > 1.05
			const limit = bounds(scale.value)
			const wantedX = direction.value === 1 || free ? from.value.x + event.translationX : from.value.x
			x.value = clamp(wantedX, limit.x)
			y.value = clamp(direction.value === 2 || free ? from.value.y + event.translationY : from.value.y, limit.y)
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
			if (hasPanels) {
				// Only a flick changes panel: a slow drag was moving the page
				const flicked = direction.value === 1 && Math.abs(event.translationX) > 10 && Math.abs(event.velocityX) > flickVelocity
				if (flicked) {
					scheduleOnRN(panelSwipe, event.translationX < 0)
				}
				return
			}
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
				if (hasPanels) {
					// Panel by panel: the whole page, and back to the panel
					if (zoomed) {
						zoomAt(1, tapX, tapY, { scale: scale.value, x: x.value, y: y.value }, true)
					} else {
						showPanel(Math.max(0, panel.current), true)
					}
				} else {
					zoomAt(zoomed ? 1 : doubleTapZoom, tapX, tapY, { scale: scale.value, x: x.value, y: y.value }, true)
				}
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
			// Panel by panel: the whole page, and back to the panel (as a double tap does)
			if (hasPanels) {
				if (zoomIn) {
					showPanel(Math.max(0, panel.current), true)
				} else {
					zoomAt(1, screen.width / 2, screen.height / 2, { scale: scale.value, x: x.value, y: y.value }, true)
				}
				return
			}
			zoomAt(zoomIn ? remoteZoom : 1, screen.width / 2, screen.height / 2, { scale: scale.value, x: x.value, y: y.value }, true)
			remoteZoomed.current = zoomIn
			setRemotePan(zoomIn)
		},
		scroll: (down) => {
			// Panel by panel, left and right move between the panels; up and down have nothing to do
			if (hasPanels) {
				return
			}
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
			if (hasPanels) {
				if (panel.current < panelCount - 1) {
					showPanel(panel.current + 1, true)
				} else {
					onNext()
				}
			} else if (!scrollWithin(true)) {
				onNext()
			}
		},
		previous: () => {
			if (hasPanels) {
				if (panel.current > 0) {
					showPanel(panel.current - 1, true)
				} else {
					onPrevious()
				}
			} else if (!scrollWithin(false)) {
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
				zoomAt(scale.value * Math.exp(-event.deltaY * 0.01), event.clientX, event.clientY - screen.top, { scale: scale.value, x: x.value, y: y.value }, false)
				return
			}
			const limit = bounds(scale.value)
			if (limit.x > 0 || limit.y > 0) {
				event.preventDefault()
				// Panel by panel the page may sit beyond its edges (a centred panel): the limit stretches to there
				const limitX = hasPanels ? Math.max(limit.x, Math.abs(x.value)) : limit.x
				const limitY = hasPanels ? Math.max(limit.y, Math.abs(y.value)) : limit.y
				x.value = clamp(x.value - event.deltaX, limitX)
				y.value = clamp(y.value - event.deltaY, limitY)
			}
		}
		window.addEventListener('wheel', onWheel, { passive: false })
		return () => window.removeEventListener('wheel', onWheel)
	})

	const view = (
		<View className="flex-1 overflow-hidden" style={{ marginTop: screen.top }}>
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
	const screen = useReaderArea()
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
