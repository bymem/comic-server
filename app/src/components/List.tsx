import { ChevronRight, type LucideIcon } from 'lucide-react-native'
import { Children, type ReactNode } from 'react'
import { Pressable, View } from 'react-native'

import { Icon, Text } from '~/components/ui'
import { cn } from '~/lib/utils'

type GroupProps = {
	title?: string
	/** Small print under the group. */
	footer?: string
	children: ReactNode
}

/** A rounded group of rows with an optional heading, like an iOS settings section. */
export function ListGroup({ title, footer, children }: GroupProps) {
	const rows = Children.toArray(children).filter(Boolean)
	return (
		<View className="gap-1.5">
			{title && (
				<Text size="sm" className="px-1 font-semibold uppercase tracking-wide text-foreground-muted">
					{title}
				</Text>
			)}
			<View className="squircle overflow-hidden rounded-2xl bg-background-surface">
				{rows.map((row, index) => (
					<View key={index} className={cn(index > 0 && 'border-t border-edge')}>
						{row}
					</View>
				))}
			</View>
			{footer && (
				<Text size="sm" className="px-1 text-foreground-muted">
					{footer}
				</Text>
			)}
		</View>
	)
}

type RowProps = {
	label: string
	/** Second line under the label. */
	description?: string
	/** Shown on the right. */
	value?: string
	icon?: LucideIcon
	destructive?: boolean
	onPress?: () => void
	/** Replaces the value on the right (e.g. a badge or spinner). */
	right?: ReactNode
	/** Lines of description before it's cut off. */
	descriptionLines?: number
}

/** One row in a ListGroup; pressable rows get a chevron. */
export function ListRow({ label, description, value, icon, destructive, onPress, right, descriptionLines = 2 }: RowProps) {
	const content = (
		<>
			{icon && <Icon as={icon} size={20} className={destructive ? 'text-fill-danger' : 'text-foreground-muted'} />}
			<View className="flex-1 gap-0.5">
				<Text className={cn(destructive && 'text-fill-danger')}>{label}</Text>
				{description && (
					<Text size="sm" className="text-foreground-muted" numberOfLines={descriptionLines}>
						{description}
					</Text>
				)}
			</View>
			{right ?? (value != null && <Text className="text-foreground-muted">{value}</Text>)}
			{onPress && !destructive && <Icon as={ChevronRight} size={18} className="text-foreground-muted" />}
		</>
	)

	const className = 'min-h-12 flex-row items-center gap-3 px-4 py-3'
	if (!onPress) {
		return <View className={className}>{content}</View>
	}
	return (
		<Pressable
			onPress={onPress}
			role="button"
			aria-label={label}
			className={cn(className, 'active:bg-background-surface-hover web:hover:bg-background-surface-hover')}
		>
			{content}
		</Pressable>
	)
}
