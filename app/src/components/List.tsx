import { ChevronRight, type LucideIcon } from 'lucide-react-native'
import { Children, createContext, type ReactNode, useContext } from 'react'
import { Platform, Switch, View } from 'react-native'

import { Icon, Text } from '~/components/ui'
import { useAccentColor } from '~/lib/accent'
import { useDesktopLayout } from '~/lib/useDesktopLayout'
import { useColorScheme } from 'nativewind'
import { cn } from '~/lib/utils'
import { Pressable } from '~/components/ui/pressable'

type GroupProps = {
	title?: string
	/** Small print under the group. */
	footer?: string
	children: ReactNode
	/** Browsing pages: rows straight on the page with thin lines between them, no box, under a big heading. */
	plain?: boolean
}

/** True inside a plain ListGroup: rows line up with the page's padding. */
const PlainContext = createContext(false)

/** A section's heading on settings and form pages (and over a ListGroup). */
export function SectionTitle({ children }: { children: ReactNode }) {
	return <Text className="text-lg font-bold desktop:text-sm desktop:font-semibold">{children}</Text>
}

/** A rounded group of rows with an optional heading, like an iOS settings section. */
export function ListGroup({ title, footer, children, plain }: GroupProps) {
	const rows = Children.toArray(children).filter(Boolean)
	if (plain) {
		return (
			// Desktop: as wide as the settings column, so a row's arrow stays near its label
			<View className="gap-3 desktop:max-w-2xl">
				{title && <Text className="text-2xl font-extrabold desktop:text-lg">{title}</Text>}
				{/* Out to the screen's edge, so the press highlight runs full width; rows pad back in */}
				<View className="-mx-5 tablet:-mx-6 desktop:-mx-5">
					<PlainContext.Provider value={true}>
						{rows.map((row, index) => (
							<View key={index}>
								{index > 0 && <View className="mx-5 border-t border-edge tablet:mx-6 desktop:mx-5" />}
								{row}
							</View>
						))}
					</PlainContext.Provider>
				</View>
				{footer && (
					<Text size="sm" className="text-foreground-muted">
						{footer}
					</Text>
				)}
			</View>
		)
	}
	return (
		<View className="gap-1.5">
			{title && <SectionTitle>{title}</SectionTitle>}
			<View className="squircle overflow-hidden rounded-3xl bg-background-surface desktop:rounded-lg">
				{rows.map((row, index) => (
					<View key={index} className={cn(index > 0 && 'border-t border-edge')}>
						{row}
					</View>
				))}
			</View>
			{footer && (
				<Text size="sm" className="text-foreground-muted">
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
	/** Shown before the label instead of an icon (e.g. an avatar). */
	leading?: ReactNode
}

/** One row in a ListGroup; pressable rows get a chevron. */
export function ListRow({ label, description, value, icon, destructive, onPress, right, descriptionLines = 2, leading }: RowProps) {
	const plain = useContext(PlainContext)
	const desktop = useDesktopLayout()
	const content = (
		<>
			{leading}
			{icon && <Icon as={icon} size={desktop ? 18 : plain ? 22 : 20} className={destructive ? 'text-fill-danger' : plain ? 'text-foreground' : 'text-foreground-muted'} />}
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

	// Plain rows: taller and roomier, lined up with the page's padding
	// Desktop: lower rows, as dense as desktop apps
	const className = plain
		? 'min-h-14 flex-row items-center gap-4 px-5 py-4 tablet:px-6 desktop:min-h-11 desktop:gap-3 desktop:px-5 desktop:py-2.5'
		: 'min-h-12 flex-row items-center gap-3 px-4 py-3 desktop:min-h-9 desktop:px-3 desktop:py-1.5'
	if (!onPress) {
		return <View className={className}>{content}</View>
	}
	return (
		<Pressable
			onPress={onPress}
			role="button"
			aria-label={label}
			// TV: a full-width row lights up rather than growing
			tvFocus="row"
			className={cn(className, 'active:bg-background-surface-hover web:hover:bg-background-surface-hover')}
		>
			{content}
		</Pressable>
	)
}

/** A row with an on/off switch; the whole row toggles it. */
export function SwitchRow({ label, description, value, onChange, disabled }: { label: string; description?: string; value: boolean; onChange: (value: boolean) => void; disabled?: boolean }) {
	const accent = useAccentColor()
	const dark = useColorScheme().colorScheme === 'dark'
	return (
		<Pressable
			onPress={() => !disabled && onChange(!value)}
			tvFocus="row"
			role="switch"
			aria-checked={value}
			aria-label={label}
			aria-disabled={disabled}
			className={cn('min-h-12 flex-row items-center gap-3 px-4 py-3', disabled && 'opacity-50')}
		>
			<View className="flex-1 gap-0.5">
				<Text>{label}</Text>
				{description && (
					<Text size="sm" className="text-foreground-muted">
						{description}
					</Text>
				)}
			</View>
			{/* TV: tvOS has no switch control, so the state is written out */}
			{Platform.isTV ? (
				<Text className={cn('font-semibold', !value && 'text-foreground-muted')} style={value ? { color: accent } : undefined}>
					{value ? 'On' : 'Off'}
				</Text>
			) : (
				// Display only: the row handles the press, so screen readers see one control
				<View pointerEvents="none" aria-hidden>
					{/* Theme colour when on, a white thumb (the web's own default is teal; activeThumbColor is web-only) */}
					<Switch value={value} disabled={disabled} trackColor={{ true: accent, false: dark ? 'rgba(255, 255, 255, 0.2)' : 'rgba(0, 0, 0, 0.15)' }} thumbColor="#ffffff" {...({ activeThumbColor: '#ffffff' } as object)} />
				</View>
			)}
		</Pressable>
	)
}
