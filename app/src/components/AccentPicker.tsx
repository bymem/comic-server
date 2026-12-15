import { View } from 'react-native'

import { Text } from '~/components/ui'
import { Pressable } from '~/components/ui/pressable'
import { accents } from '~/lib/accent'
import { cn } from '~/lib/utils'
import { type Accent, useAppearanceStore } from '~/stores/appearance'

/** The accent colours as round samples, the chosen one ringed, its name beside them (Settings → Appearance). */
export function AccentPicker() {
	const accent = useAppearanceStore((state) => state.accent)
	const setAccent = useAppearanceStore((state) => state.setAccent)
	return (
		<View className="flex-row items-center gap-3 px-4 pb-4 pt-2 desktop:gap-2 desktop:px-3 desktop:pb-3 desktop:pt-1" role="radiogroup" aria-label="Accent colour">
			{(Object.keys(accents) as Accent[]).map((key) => (
				<Pressable
					key={key}
					onPress={() => setAccent(key)}
					role="radio"
					aria-checked={accent === key}
					aria-label={accents[key].label}
					className={cn('h-10 w-10 items-center justify-center rounded-full border-2 desktop:h-7 desktop:w-7', accent === key ? 'border-foreground' : 'border-transparent')}
				>
					<View className="h-7 w-7 rounded-full desktop:h-5 desktop:w-5" style={{ backgroundColor: accents[key].fill }} />
				</Pressable>
			))}
			<Text size="sm" className="text-foreground-muted">
				{accents[accent].label}
			</Text>
		</View>
	)
}
