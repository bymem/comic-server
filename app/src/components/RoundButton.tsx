import type { LucideIcon } from 'lucide-react-native'
import { Pressable } from 'react-native'

import { FrostedCircle } from '~/components/FrostedCircle'
import { Icon, Text } from '~/components/ui'
import { cn } from '~/lib/utils'

type Props = {
	icon: LucideIcon
	/** Read by screen readers (there is no visible text). */
	label: string
	onPress: () => void
	/** A toggle (favorite, want to read): announced as a checkbox; when on, the icon takes `activeClassName` and is filled. */
	checked?: boolean
	activeClassName?: string
	/** Fill the icon when checked (a heart), or keep it an outline (a bookmark with a tick). */
	fillWhenChecked?: boolean
	disabled?: boolean
	size?: number
	/** Show the label as small text under the circle (e.g. beside a page's main button). */
	caption?: boolean
}

/** A round frosted icon button: the app's FrostedCircle with an icon, e.g. Favorite or About on a series page. */
export function RoundButton({ icon, label, onPress, checked, activeClassName = 'text-foreground-brand', fillWhenChecked, disabled, size = 44, caption }: Props) {
	return (
		<Pressable
			onPress={onPress}
			disabled={disabled}
			role={checked === undefined ? 'button' : 'checkbox'}
			aria-checked={checked}
			aria-label={label}
			className={cn('items-center gap-1 web:hover:opacity-80', disabled && 'opacity-50')}
		>
			<FrostedCircle size={size}>
				<Icon as={icon} size={size * 0.45} className={checked ? activeClassName : 'text-foreground'} fill={checked && fillWhenChecked ? 'currentColor' : 'none'} />
			</FrostedCircle>
			{caption && (
				<Text size="xs" className="text-foreground-muted" aria-hidden>
					{label}
				</Text>
			)}
		</Pressable>
	)
}
