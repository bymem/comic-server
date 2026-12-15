import { Text } from '~/components/ui'
import { useAccentColor } from '~/lib/accent'
import { cn } from '~/lib/utils'

/** TV (SwitchState.tsx elsewhere): tvOS has no switch control, so a switch row's state is written out. */
export function SwitchState({ value }: { value: boolean; disabled?: boolean }) {
	const accent = useAccentColor()
	return (
		<Text className={cn('font-semibold', !value && 'text-foreground-muted')} style={value ? { color: accent } : undefined}>
			{value ? 'On' : 'Off'}
		</Text>
	)
}
