import { Image } from 'expo-image'
import { LinearGradient } from 'expo-linear-gradient'
import { StyleSheet, View } from 'react-native'

import { usePageBackground } from '~/components/PageChrome'
import { useDesktopLayout } from '~/lib/useDesktopLayout'

// Invented covers: never real covers from the server, they'd show what's on it to anyone who opens the page
const collage = require('../../assets/login-collage.jpg')

/** The login and first-run pages' background: the comic collage, fading towards the bottom but never to solid. */
export function CollageBackground() {
	const background = usePageBackground()
	const desktop = useDesktopLayout()
	return (
		<>
			{/* Zoomed in so each cover reads larger on a phone; a desktop screen is big enough without */}
			<View className="overflow-hidden" style={StyleSheet.absoluteFill}>
				<Image source={collage} contentFit="cover" style={[StyleSheet.absoluteFill, { transform: [{ scale: desktop ? 1 : 1.4 }] }]} />
			</View>
			<LinearGradient colors={[`${background}00`, `${background}99`, `${background}cc`]} locations={[0.2, 0.55, 1]} style={StyleSheet.absoluteFill} />
		</>
	)
}
