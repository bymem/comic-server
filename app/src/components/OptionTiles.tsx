import type { LucideIcon } from 'lucide-react-native'
import { Pressable, View } from 'react-native'

import { Icon, Text } from '~/components/ui'
import { cn } from '~/lib/utils'

type Props<T extends string> = {
	options: readonly { value: T; label: string; icon: LucideIcon }[]
	value: T
	onChange: (value: T) => void
	/** Read out for the group by screen readers. */
	label: string
}

/**
 * Mutually exclusive options as a quiet row of icons, each over a small label, with no boxes: the chosen one
 * is at full strength, the others dimmed. For quick settings, like the reader's.
 */
export function OptionTiles<T extends string>({ options, value, onChange, label }: Props<T>) {
	return (
		<View className="flex-row gap-2" role="radiogroup" aria-label={label}>
			{options.map((option) => {
				const selected = option.value === value
				return (
					<Pressable
						key={option.value}
						role="radio"
						aria-checked={selected}
						aria-label={option.label}
						onPress={() => onChange(option.value)}
						className={cn('min-h-11 flex-1 items-center justify-center gap-1 px-1 active:opacity-60', !selected && 'opacity-40')}
					>
						<Icon as={option.icon} size={20} className="text-foreground" />
						<Text size="xs" numberOfLines={1} className={cn(selected && 'font-semibold')}>
							{option.label}
						</Text>
					</Pressable>
				)
			})}
		</View>
	)
}
