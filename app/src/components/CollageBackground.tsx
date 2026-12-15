import { Image } from 'expo-image'
import { LinearGradient } from 'expo-linear-gradient'
import type { ReactNode } from 'react'
import { Platform, StyleSheet, View } from 'react-native'

import { usePageBackground } from '~/components/PageChrome'
import { useDesktopLayout } from '~/lib/useDesktopLayout'

// Invented covers: never real covers from the server, they'd show what's on it to anyone who opens the page
const collage = require('../../assets/login-collage.jpg')

/** The login and first-run pages' background: the comic collage, fading towards the bottom but never to solid. */
export function CollageBackground() {
	const background = usePageBackground()
	const desktop = useLoginCard()
	// TV: no card; the whole screen is the collage, blurred and dimmed, with the page floating on it
	if (Platform.isTV) {
		return (
			<>
				<Image source={collage} contentFit="cover" blurRadius={24} style={StyleSheet.absoluteFill} />
				<View style={[StyleSheet.absoluteFill, { backgroundColor: `${background}b3` }]} />
			</>
		)
	}
	return (
		<>
			{/* Zoomed in so each cover reads larger on a phone; the desktop card is big enough without */}
			<View className="overflow-hidden" style={StyleSheet.absoluteFill}>
				<Image source={collage} contentFit="cover" style={[StyleSheet.absoluteFill, { transform: [{ scale: desktop ? 1 : 1.4 }] }]} />
			</View>
			<LinearGradient colors={[`${background}00`, `${background}99`, `${background}cc`]} locations={[0.2, 0.55, 1]} style={StyleSheet.absoluteFill} />
		</>
	)
}

/** Desktop: the login pages sit in a card; phones, tablets and TV fill the screen. */
function useLoginCard() {
	return useDesktopLayout()
}

/**
 * Desktop and TV: the login and first-run pages in a large card (the phone layout inside it), centred over the collage (blurred and dimmed).
 * Elsewhere the page as it is, filling the screen.
 */
export function LoginFrame({ children }: { children: ReactNode }) {
	const background = usePageBackground()
	const desktop = useLoginCard()
	if (!desktop) {
		return children
	}
	return (
		<View className="flex-1 items-center justify-center bg-background p-8">
			<Image source={collage} contentFit="cover" blurRadius={24} style={StyleSheet.absoluteFill} />
			<View style={[StyleSheet.absoluteFill, { backgroundColor: `${background}b3` }]} />
			<View className="squircle w-full overflow-hidden rounded-[40px] border border-edge" style={{ maxWidth: 880, height: '100%', maxHeight: 560 }}>
				{children}
			</View>
		</View>
	)
}
