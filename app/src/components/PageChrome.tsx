import { Image } from 'expo-image'
import { LinearGradient } from 'expo-linear-gradient'
import { type Href, router, useFocusEffect, useNavigation } from 'expo-router'
import { ChevronLeft, ChevronRight, PanelLeft } from 'lucide-react-native'
import { useColorScheme } from 'nativewind'
import { createContext, type ReactNode, useCallback, useRef, useState, useSyncExternalStore } from 'react'
import { Animated as RNAnimated, type NativeScrollEvent, type NativeSyntheticEvent, Platform, StyleSheet, View, useWindowDimensions } from 'react-native'
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { FrostedCircle } from '~/components/FrostedCircle'
import { Icon, Text } from '~/components/ui'
import { useAccentColor } from '~/lib/accent'
import { useControlSize, useDesktopLayout } from '~/lib/useDesktopLayout'
import { useSidebar, useSidebarInset } from '~/stores/sidebar'
import { useTabBar } from '~/stores/tabBar'
import { imageSource } from '~/lib/server'
import { tv } from '~/lib/tvScale'
import { Pressable } from '~/components/ui/pressable'

/** Same as --background in global.css, for gradients drawn in JS. */
const backgrounds = { dark: '#0b090a', light: '#ffffff' }

/** The page background as a hex colour (for gradients that fade into the page). */
export function usePageBackground() {
	const { colorScheme } = useColorScheme()
	return colorScheme === 'dark' ? backgrounds.dark : backgrounds.light
}

/** What the compact bar shows: set by the page's ScreenHeader. */
export type HeaderInfo = { title: string; subtitle?: string; backTo?: Href; backLabel?: string; actions?: ReactNode }

/**
 * Holds the page's header info for its compact bar. ScreenHeader sends it on every render (so the
 * bar's buttons stay current); only the bar re-renders, never the page, so this can't loop.
 */
function createHeaderStore() {
	let header: HeaderInfo | null = null
	const listeners = new Set<() => void>()
	return {
		set: (next: HeaderInfo) => {
			header = next
			listeners.forEach((listener) => listener())
		},
		get: () => header,
		subscribe: (listener: () => void) => {
			listeners.add(listener)
			return () => {
				listeners.delete(listener)
			}
		},
	}
}
export type HeaderStore = ReturnType<typeof createHeaderStore>

/** Lets ScreenHeader tell the page frame (Screen, CoverGrid) its title, for the compact bar. */
export const PageHeaderContext = createContext<((header: HeaderInfo) => void) | null>(null)

/**
 * Back within this tab, or to `backTo` when there's nothing to go back to (opened by link or reloaded).
 * Only this tab's stack counts: router.canGoBack() is also true when another tab was open before.
 */
export function useGoBack(backTo?: Href) {
	const navigation = useNavigation()
	return () => {
		if ((navigation.getState()?.index ?? 0) > 0) {
			navigation.goBack()
		} else if (backTo) {
			router.replace(backTo)
		}
	}
}

/** A round frosted back button; the label is for screen readers (and says where it goes). */
export function BackButton({ backTo, label = 'Back', size = 44 }: { backTo?: Href; label?: string; size?: number }) {
	const goBack = useGoBack(backTo)
	const iconSize = useControlSize(size) / 2
	return (
		<Pressable onPress={goBack} className="web:hover:opacity-80" role="link" aria-label={label}>
			<FrostedCircle size={size}>
				<Icon as={ChevronLeft} size={iconSize} className="text-foreground" />
			</FrostedCircle>
		</Pressable>
	)
}

/**
 * The page frame's shared state: the header info from ScreenHeader, and whether the page has scrolled
 * past its big title (then the compact bar shows). Its scrolling also folds and unfolds the phone tab bar.
 */
export function usePageChrome() {
	const [store] = useState(createHeaderStore)
	const [compact, setCompact] = useState(false)
	// How far the page has scrolled, for layers that move with it without re-rendering (the page cover's shade)
	const [scrollY] = useState(() => new RNAnimated.Value(0))
	const lastY = useRef(0)
	// While another page is on top, this one is hidden: its list then reports a scroll to the top, which isn't the reader's
	const shown = useRef(true)
	// The last position the list reported (to tell when putting the scroll back has worked)
	const reported = useRef(0)
	const onScroll = useCallback((event: NativeSyntheticEvent<NativeScrollEvent>) => {
		if (!shown.current) {
			return
		}
		const y = event.nativeEvent.contentOffset.y
		reported.current = y
		scrollY.setValue(y)
		// Only re-render when crossing the line, not on every scroll event
		const past = y > 64
		setCompact((current) => (current === past ? current : past))

		// Phones: the tab bar folds while scrolling down and unfolds scrolling up or near the top.
		// A few pixels of slack, so a bounce or a tiny jitter doesn't flip it
		const delta = y - lastY.current
		lastY.current = y
		const tabBar = useTabBar.getState()
		if (y < 40 || delta < -6) {
			tabBar.unfold()
		} else if (delta > 6) {
			tabBar.fold()
		}
	}, [scrollY])

	// Back to a page: it was kept but hidden meanwhile, and the browser drops a hidden list's scroll position.
	// Put it back where it was (a fresh visit starts at the top: nothing scrolled yet)
	const scrollRef = useRef<Scrollable>(null)
	useFocusEffect(
		useCallback(() => {
			shown.current = true
			const y = lastY.current
			let frame = 0
			if (y > 0) {
				reported.current = -1
				let tries = 0
				const attempt = () => {
					const list = scrollRef.current
					if (list && 'scrollToOffset' in list) {
						list.scrollToOffset({ offset: y, animated: false })
					} else {
						list?.scrollTo({ y, animated: false })
					}
					// The page may not be on screen yet (then it can't scroll): again next frame until the list reports it, ~0.5 s at most
					frame = requestAnimationFrame(() => {
						if (Math.abs(reported.current - y) > 1 && ++tries < 30) {
							attempt()
						}
					})
				}
				attempt()
			}
			return () => {
				cancelAnimationFrame(frame)
				shown.current = false
			}
		}, []),
	)
	return { store, setHeader: store.set, compact, onScroll, scrollY, scrollRef }
}

/** A page's scrolling list: a ScrollView (Screen) or a FlashList (CoverGrid). */
type Scrollable = { scrollTo: (options: { y: number; animated: boolean }) => void } | { scrollToOffset: (options: { offset: number; animated: boolean }) => void }

/** How far the compact bar's fade runs below its row. */
const barFade = 40

/**
 * Once scrolled: a bar at the top with the back button, the page title in the middle and the page's
 * buttons on the right, over the page colour fading out downwards (the content scrolls softly under it).
 */
export function CompactBar({ store, visible, scrollY }: { store: HeaderStore; visible: boolean; scrollY: RNAnimated.Value }) {
	const desktop = useDesktopLayout()
	if (desktop) {
		return <DesktopBar store={store} scrollY={scrollY} />
	}
	// TV: the fixed top bar holds the page's buttons; the title just scrolls away
	if (Platform.isTV) {
		return null
	}
	return <TouchCompactBar store={store} visible={visible} />
}

function TouchCompactBar({ store, visible }: { store: HeaderStore; visible: boolean }) {
	const insets = useSafeAreaInsets()
	const { colorScheme } = useColorScheme()
	const header = useSyncExternalStore(store.subscribe, store.get, store.get)
	// The title stays centred but clear of the buttons on the right, however many there are
	const [actionsWidth, setActionsWidth] = useState(0)
	if (!visible || !header || (!header.title && !header.backTo)) {
		return null
	}

	const background = colorScheme === 'dark' ? backgrounds.dark : backgrounds.light
	// TV: below the fixed navigation bar
	const top = Platform.isTV ? tvBarHeight : insets.top
	const solid = top + 56
	const side = Math.max(80, 20 + actionsWidth + 12)
	return (
		<Animated.View entering={FadeIn.duration(150)} exiting={FadeOut.duration(150)} style={styles.bar} pointerEvents="box-none">
			<LinearGradient
				// One even fade from solid at the very top to clear below the buttons: no hard band
				colors={[background, `${background}00`]}
				style={{ position: 'absolute', top: 0, left: 0, right: 0, height: solid + barFade }}
				pointerEvents="none"
			/>
			<View className="h-14 flex-row items-center gap-4 desktop:h-12 px-5 tablet:px-6 desktop:px-5" style={{ marginTop: top }}>
				{header.backTo && <BackButton backTo={header.backTo} label={header.backLabel} />}
				<Text numberOfLines={1} className="absolute text-center font-semibold" style={{ left: side, right: side }} aria-hidden>
					{header.title}
				</Text>
				<View className="flex-1 flex-row justify-end">
					<View onLayout={(event) => setActionsWidth(event.nativeEvent.layout.width)}>{header.actions}</View>
				</View>
			</View>
		</Animated.View>
	)
}

/** Desktop: the top bar's height; pages start their content below it. */
export const desktopBarHeight = 48

/** TV: the fixed navigation bar's height; pages start their content below it. */
export const tvBarHeight = tv(112)

/**
 * Desktop (Stump-like): a slim glass bar across the top of every page, always there: the sidebar button,
 * a breadcrumb (the page it came from › this page, the first a link back) and the page's buttons on the right.
 */
function DesktopBar({ store, scrollY }: { store: HeaderStore; scrollY: RNAnimated.Value }) {
	const header = useSyncExternalStore(store.subscribe, store.get, store.get)
	const inset = useSidebarInset()
	const toggleSidebar = useSidebar((state) => state.toggle)
	const goBack = useGoBack(header?.backTo)
	// "Back" is the default label: no page name to show, so a back arrow instead
	const parent = header?.backTo && header.backLabel && header.backLabel !== 'Back' ? header.backLabel : null
	// No background: it sits at the top of the page and scrolls away with it (never down on a pull-to-refresh bounce)
	const translateY = scrollY.interpolate({ inputRange: [0, 100000], outputRange: [0, -100000], extrapolate: 'clamp' })
	return (
		<RNAnimated.View style={[styles.bar, { left: inset, height: desktopBarHeight, transform: [{ translateY }] }]}>
			<View className="h-full flex-row items-center gap-1 px-3">
				<BarButton icon={PanelLeft} label="Show or hide the sidebar" onPress={toggleSidebar} />
				{header?.backTo && !parent && <BarButton icon={ChevronLeft} label="Back" onPress={goBack} />}
				<View className="ml-1 shrink flex-row items-center gap-1.5">
					{parent && (
						<>
							<Pressable onPress={goBack} role="link" className="web:hover:opacity-80">
								<Text size="sm" numberOfLines={1} className="text-foreground-muted">
									{parent}
								</Text>
							</Pressable>
							<Icon as={ChevronRight} size={14} className="text-foreground-muted" />
						</>
					)}
					<Text size="sm" numberOfLines={1} className="shrink font-medium">
						{header?.title}
					</Text>
					{!!header?.subtitle && (
						<Text size="xs" numberOfLines={1} className="ml-2 text-foreground-muted">
							{header.subtitle}
						</Text>
					)}
				</View>
				<View className="flex-1 flex-row items-center justify-end">{header?.actions}</View>
			</View>
		</RNAnimated.View>
	)
}

/** A small square icon button in the desktop top bar. */
function BarButton({ icon, label, onPress }: { icon: typeof PanelLeft; label: string; onPress: () => void }) {
	return (
		<Pressable onPress={onPress} aria-label={label} role="button" className="squircle h-8 w-8 items-center justify-center rounded-md web:hover:bg-background-surface-hover">
			<Icon as={icon} size={16} className="text-foreground-muted" />
		</Pressable>
	)
}

/** A soft wash of the accent colour (or `color`) behind the top of the page; scrolls away with it. */
export function Glow({ color, height = 420 }: { color?: string; height?: number }) {
	const accent = useAccentColor()
	const { colorScheme } = useColorScheme()
	// Hex alpha: stronger on dark backgrounds, a hint on light ones
	const alpha = colorScheme === 'dark' ? '40' : '1f'
	return (
		<LinearGradient
			colors={[`${color ?? accent}${alpha}`, `${color ?? accent}00`]}
			style={{ position: 'absolute', top: 0, left: 0, right: 0, height }}
			pointerEvents="none"
		/>
	)
}

/**
 * A book's or series' cover, blurred and faded into the page behind its top: each page takes its
 * colours from its own cover. Uses the small grid thumbnail; blurred this much, size doesn't show.
 */
export function Backdrop({ url, height = 560 }: { url: string; height?: number }) {
	const { colorScheme } = useColorScheme()
	const background = colorScheme === 'dark' ? backgrounds.dark : backgrounds.light
	return (
		<View style={{ position: 'absolute', top: 0, left: 0, right: 0, height }} pointerEvents="none">
			<Image source={imageSource(url)} blurRadius={60} transition={300} contentFit="cover" style={[StyleSheet.absoluteFill, { opacity: colorScheme === 'dark' ? 0.55 : 0.4 }]} />
			<LinearGradient colors={[`${background}33`, `${background}99`, background]} locations={[0, 0.55, 1]} style={StyleSheet.absoluteFill} />
		</View>
	)
}

/** The open top of a book or series page, where its cover shows clearly (from the screen's top edge). */
export function useHeroHeight() {
	const { width } = useWindowDimensions()
	return Math.min(Math.round(width * 1.2), 520)
}

/**
 * A book's or series' cover behind the whole page, barely blurred and fixed while the page scrolls.
 * A shade over it scrolls with the page: clear at the top (the cover shows as a hero), fading in towards
 * the title, then the page's colour for the rest, see-through enough that the cover still shows.
 * `dim`: the top is toned down too, for a page that shows the cover itself on top (a book).
 */
export function PageCover({ url, scrollY, dim }: { url: string; scrollY: RNAnimated.Value; dim?: boolean }) {
	const background = usePageBackground()
	const hero = useHeroHeight()
	// Moves up as the page scrolls down (never down past its start on a pull-to-refresh bounce)
	const translateY = scrollY.interpolate({ inputRange: [0, 100000], outputRange: [0, -100000], extrapolate: 'clamp' })
	return (
		<View style={[StyleSheet.absoluteFill, { overflow: 'hidden' }]} pointerEvents="none">
			{/* Strongly blurred: a wash of the cover's colours, not a picture. Zoomed in a little, so the blur's see-through edges stay off screen */}
			<Image source={imageSource(url)} blurRadius={20} transition={300} contentFit="cover" contentPosition="top" style={[StyleSheet.absoluteFill, { transform: [{ scale: 1.1 }] }]} />
			<RNAnimated.View style={{ position: 'absolute', top: 0, left: 0, right: 0, height: hero, transform: [{ translateY }] }}>
				<LinearGradient colors={[`${background}${dim ? '8c' : '00'}`, `${background}b3`, `${background}d9`]} locations={[0.35, 0.7, 1]} style={StyleSheet.absoluteFill} />
				<View style={{ position: 'absolute', top: hero, left: 0, right: 0, height: 100000, backgroundColor: `${background}d9` }} />
			</RNAnimated.View>
		</View>
	)
}

const styles = StyleSheet.create({
	bar: { position: 'absolute', top: 0, left: 0, right: 0, zIndex: 40 },
})
