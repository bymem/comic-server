import { BlurView } from 'expo-blur'
import { useColorScheme } from 'nativewind'
import type { ReactNode } from 'react'
import { type StyleProp, StyleSheet, View, type ViewStyle } from 'react-native'

import { cn } from '~/lib/utils'

type Props = {
	children?: ReactNode
	className?: string
	style?: StyleProp<ViewStyle>
	/** Blur strength, 0–100. */
	intensity?: number
	/** How much of the theme background shows over the blur, 0–1. */
	opacity?: number
	/** A little lighter than the page (darker in light mode), so it stands off it: the tab bar and its round buttons. */
	raised?: boolean
}

/**
 * A frosted surface: blurs what's behind it and tints it with the theme. Plain blur, no glass effects.
 * Web: CSS backdrop-filter (expo-blur does this itself).
 */
export function Frosted({ children, className, style, intensity = 40, opacity = 0.6, raised }: Props) {
	const { colorScheme } = useColorScheme()
	const dark = colorScheme === 'dark'
	// Same as --background (global.css), see-through; Tailwind's /60 opacity doesn't work on hex variables
	const backgroundColor = dark ? `rgba(11, 9, 10, ${opacity})` : `rgba(255, 255, 255, ${opacity})`
	// BlurView doesn't take classes, so it fills a plain view that does. The tint alone is too
	// see-through over bright covers; the translucent background evens it out. The blur sits at the
	// back (z-index), or it would cover children that aren't views, like icons.
	return (
		<View className={cn('overflow-hidden', className)} style={[{ backgroundColor, zIndex: 0 }, style]}>
			<BlurView intensity={intensity} tint={dark ? 'dark' : 'light'} style={[StyleSheet.absoluteFill, { zIndex: -1 }]} />
			{raised && <View className="absolute inset-0 bg-black/5 dark:bg-white/10" />}
			{children}
		</View>
	)
}
