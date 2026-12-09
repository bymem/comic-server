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
 * Mutually exclusive options as big tiles, an icon over a short label: easy to hit with a thumb and to tell
 * apart at a glance. The chosen one is solid (the text colour as fill). For quick settings, like the reader's.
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
						className={cn(
							'squircle h-[72px] flex-1 items-center justify-center gap-1.5 rounded-2xl px-1',
							selected ? 'bg-foreground' : 'bg-background-surface active:bg-background-surface-hover',
						)}
					>
						<Icon as={option.icon} size={22} className={selected ? 'text-background' : 'text-foreground'} />
						<Text size="sm" numberOfLines={1} className={cn('font-medium', selected ? 'text-background' : 'text-foreground-muted')}>
							{option.label}
						</Text>
					</Pressable>
				)
			})}
		</View>
	)
}
