import { Image } from 'expo-image'
import { LinearGradient } from 'expo-linear-gradient'
import { StyleSheet } from 'react-native'

import { usePageBackground } from '~/components/PageChrome'

// Invented covers: never real covers from the server, they'd show what's on it to anyone who opens the page
const collage = require('../../assets/login-collage.jpg')

/** The login and first-run pages' background: the comic collage, fading towards the bottom but never to solid. */
export function CollageBackground() {
	const background = usePageBackground()
	return (
		<>
			<Image source={collage} contentFit="cover" style={StyleSheet.absoluteFill} />
			<LinearGradient colors={[`${background}00`, `${background}99`, `${background}cc`]} locations={[0.2, 0.55, 1]} style={StyleSheet.absoluteFill} />
		</>
	)
}
