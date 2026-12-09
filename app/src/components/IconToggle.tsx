import type { LucideIcon } from 'lucide-react-native'
import { Pressable, View } from 'react-native'

import { Icon, Text } from '~/components/ui'
import { cn } from '~/lib/utils'

type Props = {
	icon: LucideIcon
	/** What it does, read out by screen readers. */
	label: string
	selected: boolean
	onPress: () => void
	/** Show the label beside the square (the whole row is the button), for icons that don't speak for themselves. */
	showLabel?: boolean
}

/**
 * A small square button with an outline, for settings set in a row (like text alignment): the chosen one
 * gets the accent outline and a light accent tint.
 */
export function IconToggle({ icon, label, selected, onPress, showLabel = false }: Props) {
	return (
		<Pressable onPress={onPress} role="button" aria-label={label} aria-pressed={selected} className="flex-row items-center gap-3 active:opacity-60">
			<View className={cn('h-11 w-12 items-center justify-center rounded-lg border', selected ? 'border-edge-brand bg-fill-brand-secondary' : 'border-edge')}>
				<Icon as={icon} size={20} className={selected ? 'text-foreground-brand' : 'text-foreground'} />
			</View>
			{showLabel && <Text className={selected ? 'text-foreground-brand' : 'text-foreground'}>{label}</Text>}
		</Pressable>
	)
}
