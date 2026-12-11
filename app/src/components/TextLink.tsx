import { Pressable } from 'react-native'

import { Text } from '~/components/ui'
import { useTVFocus } from '~/lib/tvFocus'

type Props = {
	label: string
	/** Grey instead of the accent colour (e.g. Change server). */
	muted?: boolean
	/** Small text (default) or the normal size (e.g. a sheet's Close). */
	size?: 'sm' | 'default'
	onPress: () => void
	className: string
}

/**
 * A text button without a shape (Edit, Change server, Use password, a sheet's Close), grey (`muted`) or in the
 * accent colour. TV: no ring, the text changes colour while the remote is on it (grey turns accent, accent turns white).
 */
export function TextLink({ label, muted, size = 'sm', onPress, className }: Props) {
	const { focused, focusProps } = useTVFocus({})
	const colour = muted ? (focused ? 'text-foreground-brand' : 'text-foreground-muted') : focused ? 'font-semibold text-foreground' : 'font-semibold text-foreground-brand'
	return (
		<Pressable onPress={onPress} role="button" className={className} {...focusProps}>
			<Text size={size} className={colour}>
				{label}
			</Text>
		</Pressable>
	)
}
