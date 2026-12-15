import { View } from 'react-native'

import { Text } from '~/components/ui'
import { cn } from '~/lib/utils'
import { Pressable } from '~/components/ui/pressable'

type Props<T extends string> = {
	options: readonly { value: T; label: string }[]
	value: T
	onChange: (value: T) => void
	/** Small, sized to its labels: a desktop top bar's tabs. */
	compact?: boolean
}

/** A row of mutually exclusive options (e.g. library type). */
export function Segmented<T extends string>({ options, value, onChange, compact }: Props<T>) {
	return (
		<View className={cn('flex-row bg-background-surface', compact ? 'self-start rounded-lg p-0.5' : 'rounded-full p-1 desktop:squircle desktop:rounded-lg desktop:p-0.5')}>
			{options.map((option) => {
				const selected = option.value === value
				return (
					<Pressable
						key={option.value}
						role="radio"
						aria-checked={selected}
						onPress={() => onChange(option.value)}
						className={cn(
							'items-center justify-center',
							compact ? 'h-7 rounded-md px-3' : 'min-h-10 flex-1 rounded-full px-1 desktop:min-h-7 desktop:rounded-md',
							selected && 'bg-white shadow-sm dark:bg-white/20',
						)}
					>
						<Text size="sm" numberOfLines={1} className={cn('font-medium', !selected && 'text-foreground-muted')}>
							{option.label}
						</Text>
					</Pressable>
				)
			})}
		</View>
	)
}
