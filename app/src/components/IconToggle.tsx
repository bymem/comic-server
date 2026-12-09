import type { LucideIcon } from 'lucide-react-native'
import { Pressable } from 'react-native'

import { Icon } from '~/components/ui'
import { cn } from '~/lib/utils'

type Props = {
	icon: LucideIcon
	/** What it does, read out by screen readers. */
	label: string
	selected: boolean
	onPress: () => void
}

/**
 * A small square button with an outline, for settings set in a row (like text alignment): the chosen one
 * gets the accent outline and a light accent tint.
 */
export function IconToggle({ icon, label, selected, onPress }: Props) {
	return (
		<Pressable
			onPress={onPress}
			role="button"
			aria-label={label}
			aria-pressed={selected}
			className={cn(
				'h-11 w-12 items-center justify-center rounded-lg border active:opacity-60',
				selected ? 'border-edge-brand bg-fill-brand-secondary' : 'border-edge',
			)}
		>
			<Icon as={icon} size={20} className={selected ? 'text-foreground-brand' : 'text-foreground'} />
		</Pressable>
	)
}
