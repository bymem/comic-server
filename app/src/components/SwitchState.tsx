import { useColorScheme } from 'nativewind'
import { Switch, View } from 'react-native'

import { useAccentColor } from '~/lib/accent'

/** A switch row's on/off: a switch, display only (the row handles the press, so screen readers see one control). (TV: SwitchState.tv.tsx.) */
export function SwitchState({ value, disabled }: { value: boolean; disabled?: boolean }) {
	const accent = useAccentColor()
	const dark = useColorScheme().colorScheme === 'dark'
	return (
		<View pointerEvents="none" aria-hidden>
			{/* Theme colour when on, a white thumb (the web's own default is teal; activeThumbColor is web-only) */}
			<Switch value={value} disabled={disabled} trackColor={{ true: accent, false: dark ? 'rgba(255, 255, 255, 0.2)' : 'rgba(0, 0, 0, 0.15)' }} thumbColor="#ffffff" {...({ activeThumbColor: '#ffffff' } as object)} />
		</View>
	)
}
