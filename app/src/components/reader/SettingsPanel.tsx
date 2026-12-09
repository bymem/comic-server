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
 * Layout and page size as samples, then direction and two-page spreads as a row of small buttons.
 */
export function SettingsPanel({ settings, onChange, wideScreen }: Props) {
	const paged = settings.mode === 'Paged'
	const rtl = settings.direction === 'RightToLeft'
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

					<View className="gap-2">
						<View className="flex-row gap-2">
							<IconToggle icon={ArrowRight} label="Left to right" selected={!rtl} onPress={() => onChange({ direction: 'LeftToRight' })} />
							<IconToggle icon={ArrowLeft} label="Right to left" selected={rtl} onPress={() => onChange({ direction: 'RightToLeft' })} />
							<View className="flex-1" />
							<IconToggle icon={BookOpen} label="Two pages side by side" selected={!!settings.spreads} onPress={() => onChange({ spreads: !settings.spreads })} />
						</View>
						{!wideScreen && (
							<Text size="xs" className="text-right text-foreground-muted">
								Two pages side by side on wide screens only
							</Text>
						)}
					</View>
				</>
			)}
		</>
	)
}
