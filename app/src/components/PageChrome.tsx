import { Image } from 'expo-image'
import { LinearGradient } from 'expo-linear-gradient'
import { type Href, router, useNavigation } from 'expo-router'
import { ChevronLeft } from 'lucide-react-native'
import { useColorScheme } from 'nativewind'
import { createContext, useCallback, useRef, useState } from 'react'
import { type NativeScrollEvent, type NativeSyntheticEvent, Pressable, StyleSheet, View } from 'react-native'
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { Frosted } from '~/components/Frosted'
import { Icon, Text } from '~/components/ui'
import { useAccentColor } from '~/lib/accent'
import { useTabBar } from '~/stores/tabBar'

/** Same as --background in global.css, for gradients drawn in JS. */
const backgrounds = { dark: '#0b090a', light: '#ffffff' }

/** What the compact bar shows: set by the page's ScreenHeader. */
export type HeaderInfo = { title: string; backTo?: Href; backLabel?: string }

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
			<Frosted className="items-center justify-center rounded-full border border-edge" style={{ width: size, height: size }}>
				<Icon as={ChevronLeft} size={size / 2} className="text-foreground" />
			</Frosted>
		</Pressable>
	)
}

/**
 * The page frame's shared state: the header info from ScreenHeader, and whether the page has scrolled
 * past its big title (then the compact bar shows). Its scrolling also folds and unfolds the phone tab bar.
 */
export function usePageChrome() {
	const [header, setHeader] = useState<HeaderInfo | null>(null)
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
	return { header, setHeader, compact, onScroll }
}

/** Once scrolled: a frosted bar at the top with the page title in the middle and the back button. */
export function CompactBar({ header, visible }: { header: HeaderInfo | null; visible: boolean }) {
	const insets = useSafeAreaInsets()
	if (!visible || !header || (!header.title && !header.backTo)) {
		return null
	}

	return (
		<Animated.View entering={FadeIn.duration(150)} exiting={FadeOut.duration(150)} style={styles.bar}>
			<Frosted intensity={50} opacity={0.7} className="border-b border-edge" style={{ paddingTop: insets.top }}>
				<View className="h-14 flex-row items-center px-5 tablet:px-6">
					{header.backTo && <BackButton backTo={header.backTo} label={header.backLabel} size={36} />}
					<Text numberOfLines={1} className="absolute left-16 right-16 text-center font-semibold" aria-hidden>
						{header.title}
					</Text>
				</View>
			</Frosted>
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

const styles = StyleSheet.create({
	bar: { position: 'absolute', top: 0, left: 0, right: 0, zIndex: 40 },
})
