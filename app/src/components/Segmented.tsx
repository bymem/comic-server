import { Pressable, View } from 'react-native'

import { Text } from '~/components/ui'
import { cn } from '~/lib/utils'

type Props<T extends string> = {
	options: readonly { value: T; label: string }[]
	value: T
	onChange: (value: T) => void
}

/** A row of mutually exclusive options (e.g. library type). */
export function Segmented<T extends string>({ options, value, onChange }: Props<T>) {
	return (
		<View className="squircle flex-row rounded-xl bg-background-surface p-1">
			{options.map((option) => {
				const selected = option.value === value
				return (
					<Pressable
						key={option.value}
						role="radio"
						aria-checked={selected}
						onPress={() => onChange(option.value)}
						className={cn('squircle min-h-11 flex-1 items-center justify-center rounded-lg px-2', selected && 'bg-background shadow-sm')}
					>
						<Text size="sm" className={cn('font-medium', !selected && 'text-foreground-muted')}>
							{option.label}
						</Text>
					</Pressable>
				)
			})}
		</View>
	)
}
