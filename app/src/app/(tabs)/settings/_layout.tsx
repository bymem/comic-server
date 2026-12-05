import { Stack } from 'expo-router'

/** Settings pages push onto their own stack, so the tab bar stays and back works. */
export default function SettingsLayout() {
	return <Stack screenOptions={{ headerShown: false }} />
}
