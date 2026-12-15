import type { LucideIcon } from 'lucide-react-native'

import { FrostedCircle } from '~/components/FrostedCircle'
import { Icon } from '~/components/ui'
import { useControlSize } from '~/lib/useDesktopLayout'
import { cn } from '~/lib/utils'
import { Pressable } from '~/components/ui/pressable'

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
}

/** A round frosted icon button: the app's FrostedCircle with an icon, e.g. Favorite or About on a series page. */
export function RoundButton({ icon, label, onPress, checked, activeClassName = 'text-foreground-brand', fillWhenChecked, disabled, size = 44 }: Props) {
	const iconSize = useControlSize(size) * 0.45
	return (
		<Pressable
			onPress={onPress}
			disabled={disabled}
			role={checked === undefined ? 'button' : 'checkbox'}
			aria-checked={checked}
			aria-label={label}
			className={cn('web:hover:opacity-80', disabled && 'opacity-50')}
		>
			<FrostedCircle size={size}>
				<Icon as={icon} size={iconSize} className={checked ? activeClassName : 'text-foreground'} fill={checked && fillWhenChecked ? 'currentColor' : 'none'} />
			</FrostedCircle>
		</Pressable>
	)
}
