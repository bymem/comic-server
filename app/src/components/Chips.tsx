import { View } from 'react-native'

import { Text } from '~/components/ui'
import { cn } from '~/lib/utils'
import { Pressable } from '~/components/ui/pressable'

/** A wrapping row of choices; `selected` are highlighted. Single or multiple choice, decided by the caller. */
export function Chips<T extends string | number>({
	options,
	selected,
	onToggle,
	label,
}: {
	options: { value: T; label: string }[]
	selected: T[]
	onToggle: (value: T) => void
	label: string
}) {
	return (
		<View className="flex-row flex-wrap gap-1.5" aria-label={label}>
			{options.map((option) => {
				const on = selected.includes(option.value)
				return (
					<Pressable
						key={String(option.value)}
						onPress={() => onToggle(option.value)}
						className={cn('squircle min-h-8 justify-center rounded-full px-3', on ? 'bg-fill-brand' : 'bg-background-surface')}
						role="checkbox"
						aria-checked={on}
						aria-label={option.label}
					>
						<Text size="sm" className={cn(on && 'text-foreground-on-fill')}>
							{option.label}
						</Text>
					</Pressable>
				)
			})}
		</View>
	)
}
