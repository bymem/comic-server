import type { LucideIcon } from 'lucide-react-native'
import { type ReactNode, useContext } from 'react'
import { View } from 'react-native'

import { Icon, Text } from '~/components/ui'
import { cn } from '~/lib/utils'
import { FocusOverlay, Pressable, TVFocusedContext } from '~/components/ui/pressable'

type Props<T extends string> = {
	/** Each option shows an icon, or its own sample (a colour, a font), or only its label when it has neither. */
	options: readonly { value: T; label: string; icon?: LucideIcon; sample?: (selected: boolean) => ReactNode }[]
	value: T
	onChange: (value: T) => void
	/** Read out for the group by screen readers. */
	label: string
}

/**
 * Mutually exclusive options shown as samples, an icon over a small label, together in one rounded box like a
 * ListGroup row. The chosen one is in the accent colour, the others plain. For quick settings, like the reader's.
 */
export function OptionTiles<T extends string>({ options, value, onChange, label }: Props<T>) {
	return (
		<View className="squircle flex-row gap-2 rounded-3xl bg-background-surface px-2 py-3" role="radiogroup" aria-label={label}>
			{options.map((option) => {
				const selected = option.value === value
				return (
					<Pressable
						key={option.value}
						role="radio"
						aria-checked={selected}
						aria-label={option.label}
						onPress={() => onChange(option.value)}
						tvFocus="self"
						className="min-h-11 flex-1 items-center justify-center gap-1.5 px-1 active:opacity-60"
					>
						<TileFocus />
						{option.icon && <Icon as={option.icon} size={22} strokeWidth={1.75} className={selected ? 'text-foreground-brand' : 'text-foreground'} />}
						{option.sample?.(selected)}
						<Text size={option.icon || option.sample ? 'xs' : 'sm'} numberOfLines={1} className={selected ? 'text-foreground-brand' : 'text-foreground-muted'}>
							{option.label}
						</Text>
					</Pressable>
				)
			})}
		</View>
	)
}

/** TV: the tile the remote is on gets the theme-colour overlay the other controls use. */
function TileFocus() {
	const focused = useContext(TVFocusedContext)
	return focused ? <FocusOverlay className="-inset-y-2 rounded-2xl" /> : null
}
