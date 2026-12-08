import { Image } from 'expo-image'
import { LinearGradient } from 'expo-linear-gradient'
import { type Href, router, useNavigation } from 'expo-router'
import { ChevronLeft } from 'lucide-react-native'
import { useColorScheme } from 'nativewind'
import { createContext, type ReactNode, useCallback, useRef, useState, useSyncExternalStore } from 'react'
import { type NativeScrollEvent, type NativeSyntheticEvent, Pressable, StyleSheet, View } from 'react-native'
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { FrostedCircle } from '~/components/FrostedCircle'
import { Icon, Text } from '~/components/ui'
import { useAccentColor } from '~/lib/accent'
import { useTabBar } from '~/stores/tabBar'

/** Same as --background in global.css, for gradients drawn in JS. */
const backgrounds = { dark: '#0b090a', light: '#ffffff' }

/** The page background as a hex colour (for gradients that fade into the page). */
export function usePageBackground() {
	const { colorScheme } = useColorScheme()
	return colorScheme === 'dark' ? backgrounds.dark : backgrounds.light
}

/** What the compact bar shows: set by the page's ScreenHeader. */
export type HeaderInfo = { title: string; backTo?: Href; backLabel?: string; actions?: ReactNode }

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
	return (
		<Pressable onPress={goBack} className="web:hover:opacity-80" role="link" aria-label={label}>
			<FrostedCircle size={size}>
				<Icon as={ChevronLeft} size={size / 2} className="text-foreground" />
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
	const lastY = useRef(0)
	const onScroll = useCallback((event: NativeSyntheticEvent<NativeScrollEvent>) => {
		const y = event.nativeEvent.contentOffset.y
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
	}, [])
	return { store, setHeader: store.set, compact, onScroll }
}

/** How far the compact bar's fade runs below its row. */
const barFade = 40

/**
 * Once scrolled: a bar at the top with the back button, the page title in the middle and the page's
 * buttons on the right, over the page colour fading out downwards (the content scrolls softly under it).
 */
export function CompactBar({ store, visible }: { store: HeaderStore; visible: boolean }) {
	const insets = useSafeAreaInsets()
	const { colorScheme } = useColorScheme()
	const header = useSyncExternalStore(store.subscribe, store.get, store.get)
	// The title stays centred but clear of the buttons on the right, however many there are
	const [actionsWidth, setActionsWidth] = useState(0)
	if (!visible || !header || (!header.title && !header.backTo)) {
		return null
	}

	const background = colorScheme === 'dark' ? backgrounds.dark : backgrounds.light
	const solid = insets.top + 56
	const side = Math.max(80, 20 + actionsWidth + 12)
	return (
		<Animated.View entering={FadeIn.duration(150)} exiting={FadeOut.duration(150)} style={styles.bar} pointerEvents="box-none">
			<LinearGradient
				// One even fade from solid at the very top to clear below the buttons: no hard band
				colors={[background, `${background}00`]}
				style={{ position: 'absolute', top: 0, left: 0, right: 0, height: solid + barFade }}
				pointerEvents="none"
			/>
			<View className="h-14 flex-row items-center gap-4 px-5 tablet:px-6" style={{ marginTop: insets.top }}>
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
			<Image source={{ uri: url }} blurRadius={60} transition={300} contentFit="cover" style={[StyleSheet.absoluteFill, { opacity: colorScheme === 'dark' ? 0.55 : 0.4 }]} />
			<LinearGradient colors={[`${background}33`, `${background}99`, background]} locations={[0, 0.55, 1]} style={StyleSheet.absoluteFill} />
		</View>
	)
}

/**
 * A book's or series' cover behind the whole page, a little blurred and toned down to the theme
 * (darkened in dark mode, washed light in light mode) so the page's text reads over it. Fixed while the page scrolls.
 */
export function PageCover({ url }: { url: string }) {
	const background = usePageBackground()
	return (
		<View style={StyleSheet.absoluteFill} pointerEvents="none">
			<Image source={{ uri: url }} blurRadius={6} transition={300} contentFit="cover" style={StyleSheet.absoluteFill} />
			<View style={[StyleSheet.absoluteFill, { backgroundColor: `${background}bf` }]} />
		</View>
	)
}

const styles = StyleSheet.create({
	bar: { position: 'absolute', top: 0, left: 0, right: 0, zIndex: 40 },
})
