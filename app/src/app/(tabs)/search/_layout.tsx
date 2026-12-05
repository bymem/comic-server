import { Stack } from 'expo-router'

/** This tab's own page stack: series and book pages push here, so back returns within the tab. */
export default function TabStackLayout() {
	return <Stack screenOptions={{ headerShown: false }} />
}
