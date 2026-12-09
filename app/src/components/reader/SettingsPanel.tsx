import { ArrowLeft, ArrowRight, BookOpen, GalleryHorizontal, GalleryVertical, Maximize, MoveHorizontal, MoveVertical } from 'lucide-react-native'
import { View } from 'react-native'

import type { ReaderSettingsDto } from '~/api/generated'
import { IconToggle } from '~/components/IconToggle'
import { OptionTiles } from '~/components/OptionTiles'
import { Text } from '~/components/ui'

type Props = {
	settings: ReaderSettingsDto
	onChange: (patch: Partial<ReaderSettingsDto>) => void
	/** Whether this screen is wide enough for spreads (otherwise the option is explained). */
	wideScreen: boolean
}

/**
 * Reader settings; they apply at once and become this library's defaults for the user (spec 4.7).
 * Layout, page size and direction as samples, then two-page spreads as a small square button.
 */
export function SettingsPanel({ settings, onChange, wideScreen }: Props) {
	const paged = settings.mode === 'Paged'
	return (
		<>
			<OptionTiles
				label="Layout"
				options={[
					{ value: 'Paged', label: 'Pages', icon: GalleryHorizontal },
					{ value: 'Vertical', label: 'Scroll', icon: GalleryVertical },
				]}
				value={settings.mode ?? 'Paged'}
				onChange={(mode) => onChange({ mode })}
			/>

			{paged && (
				<>
					<OptionTiles
						label="Page size"
						options={[
							{ value: 'Screen', label: 'Whole page', icon: Maximize },
							{ value: 'Width', label: 'Fit width', icon: MoveHorizontal },
							{ value: 'Height', label: 'Fit height', icon: MoveVertical },
						]}
						value={settings.fit ?? 'Screen'}
						onChange={(fit) => onChange({ fit })}
					/>

					<OptionTiles
						label="Reading direction"
						options={[
							{ value: 'LeftToRight', label: 'Left to right', icon: ArrowRight },
							{ value: 'RightToLeft', label: 'Right to left', icon: ArrowLeft },
						]}
						value={settings.direction ?? 'LeftToRight'}
						onChange={(direction) => onChange({ direction })}
					/>

					<View className="gap-2">
						<IconToggle
							icon={BookOpen}
							label="Two pages side by side"
							showLabel
							selected={!!settings.spreads}
							onPress={() => onChange({ spreads: !settings.spreads })}
						/>
						{!wideScreen && (
							<Text size="xs" className="text-foreground-muted">
								On wide screens only, like an iPad in landscape or a computer.
							</Text>
						)}
					</View>
				</>
			)}
		</>
	)
}
