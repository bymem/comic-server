import { View } from 'react-native'

import type { ReaderSettingsDto } from '~/api/generated'
import { Segmented } from '~/components/Segmented'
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
				<Segmented
					options={[
						{ value: 'Paged', label: 'Pages' },
						{ value: 'Vertical', label: 'Scroll down' },
					]}
					value={settings.mode ?? 'Paged'}
					onChange={(mode) => onChange({ mode })}
				/>
			</View>

			{paged && (
				<>
					<View className="gap-2">
						<FieldLabel>Reading direction</FieldLabel>
						<Segmented
							options={[
								{ value: 'LeftToRight', label: 'Left to right' },
								{ value: 'RightToLeft', label: 'Right to left' },
							]}
							value={settings.direction ?? 'LeftToRight'}
							onChange={(direction) => onChange({ direction })}
						/>
					</View>

					<View className="gap-2">
						<FieldLabel>Page size</FieldLabel>
						<Segmented
							options={[
								{ value: 'Screen', label: 'Whole page' },
								{ value: 'Width', label: 'Fit width' },
								{ value: 'Height', label: 'Fit height' },
							]}
							value={settings.fit ?? 'Screen'}
							onChange={(fit) => onChange({ fit })}
						/>
					</View>

					<View className="gap-2">
						<FieldLabel>Two pages side by side</FieldLabel>
						<Segmented
							options={[
								{ value: 'on', label: 'On' },
								{ value: 'off', label: 'Off' },
							]}
							value={settings.spreads ? 'on' : 'off'}
							onChange={(value) => onChange({ spreads: value === 'on' })}
						/>
						<Text size="sm" className="text-foreground-muted">
							{wideScreen
								? 'On wide screens. The cover and wide pages are shown on their own.'
								: 'Used on wide screens only, like an iPad in landscape or a computer.'}
						</Text>
					</View>
				</>
			)}

			<Text size="sm" className="text-foreground-muted">
				Saved for this library.
			</Text>
		</>
	)
}
