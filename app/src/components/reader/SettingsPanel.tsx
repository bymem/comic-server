import { ArrowLeft, ArrowRight, GalleryHorizontal, GalleryVertical, Maximize, MoveHorizontal, MoveVertical } from 'lucide-react-native'
import { View } from 'react-native'

import type { ReaderSettingsDto } from '~/api/generated'
import { ListGroup, SwitchRow } from '~/components/List'
import { OptionTiles } from '~/components/OptionTiles'
import { FieldLabel, Text } from '~/components/ui'

type Props = {
	settings: ReaderSettingsDto
	onChange: (patch: Partial<ReaderSettingsDto>) => void
	/** Whether this screen is wide enough for spreads (otherwise the option is explained). */
	wideScreen: boolean
}

/** Reader settings; they apply at once and become this library's defaults for the user (spec 4.7). */
export function SettingsPanel({ settings, onChange, wideScreen }: Props) {
	const paged = settings.mode === 'Paged'
	return (
		<>
			<View className="gap-2">
				<FieldLabel>Layout</FieldLabel>
				<OptionTiles
					label="Layout"
					options={[
						{ value: 'Paged', label: 'Pages', icon: GalleryHorizontal },
						{ value: 'Vertical', label: 'Scroll', icon: GalleryVertical },
					]}
					value={settings.mode ?? 'Paged'}
					onChange={(mode) => onChange({ mode })}
				/>
			</View>

			{paged && (
				<>
					<View className="gap-2">
						<FieldLabel>Reading direction</FieldLabel>
						<OptionTiles
							label="Reading direction"
							options={[
								{ value: 'LeftToRight', label: 'Left to right', icon: ArrowRight },
								{ value: 'RightToLeft', label: 'Right to left', icon: ArrowLeft },
							]}
							value={settings.direction ?? 'LeftToRight'}
							onChange={(direction) => onChange({ direction })}
						/>
					</View>

					<View className="gap-2">
						<FieldLabel>Page size</FieldLabel>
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
					</View>

					<ListGroup
						footer={
							wideScreen
								? 'On wide screens. The cover and wide pages are shown on their own.'
								: 'Used on wide screens only, like an iPad in landscape or a computer.'
						}
					>
						<SwitchRow label="Two pages side by side" value={!!settings.spreads} onChange={(spreads) => onChange({ spreads })} />
					</ListGroup>
				</>
			)}

			<Text size="sm" className="text-foreground-muted">
				Saved for this library.
			</Text>
		</>
	)
}
