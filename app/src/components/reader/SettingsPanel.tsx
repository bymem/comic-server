import { ArrowLeft, ArrowRight, GalleryHorizontal, GalleryVertical, LayoutPanelLeft, Maximize, MoveHorizontal, MoveVertical } from 'lucide-react-native'
import { View } from 'react-native'

import type { ReaderSettingsDto } from '~/api/generated'
import { ListGroup, SwitchRow } from '~/components/List'
import { OptionTiles } from '~/components/OptionTiles'

type Props = {
	settings: ReaderSettingsDto
	onChange: (patch: Partial<ReaderSettingsDto>) => void
	/** Whether this screen is wide enough for spreads (otherwise the option is explained). */
	wideScreen: boolean
}

/**
 * Reader settings; they apply at once and become this library's defaults for the user (spec 4.7).
 * Layout, page size and direction as samples, then two-page spreads as a switch. Panel by panel reads whole
 * single pages, so only the direction applies to it.
 */
export function SettingsPanel({ settings, onChange, wideScreen }: Props) {
	const paged = settings.mode === 'Paged'
	const panels = settings.mode === 'Panels'
	return (
		// Closer together than the sheet's usual spacing: the boxes read as one group
		<View className="gap-3">
			<OptionTiles
				label="Layout"
				options={[
					{ value: 'Paged', label: 'Pages', icon: GalleryHorizontal },
					{ value: 'Vertical', label: 'Scroll', icon: GalleryVertical },
					{ value: 'Panels', label: 'Panels', icon: LayoutPanelLeft },
				]}
				value={settings.mode ?? 'Paged'}
				onChange={(mode) => onChange({ mode })}
			/>

			{paged && (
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
			)}

			{(paged || panels) && (
				<OptionTiles
					label="Reading direction"
					options={[
						{ value: 'LeftToRight', label: 'Left to right', icon: ArrowRight },
						{ value: 'RightToLeft', label: 'Right to left', icon: ArrowLeft },
					]}
					value={settings.direction ?? 'LeftToRight'}
					onChange={(direction) => onChange({ direction })}
				/>
			)}

			{paged && (
				<ListGroup
					footer={
						wideScreen
							? 'On wide screens. The cover and wide pages are shown on their own.'
							: 'Used on wide screens only, like an iPad in landscape or a computer.'
					}
				>
					<SwitchRow label="Two pages side by side" value={!!settings.spreads} onChange={(spreads) => onChange({ spreads })} />
				</ListGroup>
			)}
		</View>
	)
}
