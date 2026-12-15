import { Image } from 'expo-image'
import type { ReactNode } from 'react'
import { StyleSheet, View } from 'react-native'

import { usePageBackground } from '~/components/PageChrome'

// Invented covers: never real covers from the server, they'd show what's on it to anyone who opens the page
const collage = require('../../assets/login-collage.jpg')

/** TV (CollageBackground.tsx elsewhere): the whole screen is the comic collage, blurred and dimmed, with the page floating on it. */
export function CollageBackground() {
	const background = usePageBackground()
	return (
		<>
			<Image source={collage} contentFit="cover" blurRadius={24} style={StyleSheet.absoluteFill} />
			<View style={[StyleSheet.absoluteFill, { backgroundColor: `${background}b3` }]} />
		</>
	)
}

/** TV: no card, the login pages fill the screen. */
export function LoginFrame({ children }: { children: ReactNode }) {
	return children
}
