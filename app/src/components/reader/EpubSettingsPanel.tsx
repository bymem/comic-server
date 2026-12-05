import { Minus, Plus } from 'lucide-react-native'
import { Pressable, View } from 'react-native'

import type { EpubSettingsDto } from '~/api/generated'
import { Segmented } from '~/components/Segmented'
import { FieldLabel, Icon, Text } from '~/components/ui'

type Props = {
	settings: EpubSettingsDto
	onChange: (patch: Partial<EpubSettingsDto>) => void
}

const minFontSize = 50
const maxFontSize = 300
const fontSizeStep = 10

/** E-book settings (spec 4.4); they apply at once and become this library's defaults for the user (spec 4.7). */
export function EpubSettingsPanel({ settings, onChange }: Props) {
	const fontSize = settings.fontSize ?? 100
	const setFontSize = (value: number) => onChange({ fontSize: Math.min(maxFontSize, Math.max(minFontSize, value)) })

	return (
		<>
			<View className="gap-2">
				<FieldLabel>Text size</FieldLabel>
				<View className="squircle flex-row items-center rounded-xl bg-background-surface">
					<Pressable
						onPress={() => setFontSize(fontSize - fontSizeStep)}
						disabled={fontSize <= minFontSize}
						className="h-11 w-14 items-center justify-center disabled:opacity-40"
						aria-label="Smaller text"
						role="button"
					>
						<Icon as={Minus} size={18} />
					</Pressable>
					<Text className="flex-1 text-center" style={{ fontVariant: ['tabular-nums'] }}>
						{fontSize}%
					</Text>
					<Pressable
						onPress={() => setFontSize(fontSize + fontSizeStep)}
						disabled={fontSize >= maxFontSize}
						className="h-11 w-14 items-center justify-center disabled:opacity-40"
						aria-label="Larger text"
						role="button"
					>
						<Icon as={Plus} size={18} />
					</Pressable>
				</View>
			</View>

			<View className="gap-2">
				<FieldLabel>Theme</FieldLabel>
				<Segmented
					options={[
						{ value: 'White', label: 'White' },
						{ value: 'Sepia', label: 'Sepia' },
						{ value: 'Dark', label: 'Dark' },
						{ value: 'Black', label: 'Black' },
					]}
					value={settings.theme ?? 'White'}
					onChange={(theme) => onChange({ theme })}
				/>
			</View>

			<View className="gap-2">
				<FieldLabel>Font</FieldLabel>
				<Segmented
					options={[
						{ value: 'Original', label: "Book's own" },
						{ value: 'Serif', label: 'Serif' },
						{ value: 'SansSerif', label: 'Sans serif' },
					]}
					value={settings.font ?? 'Original'}
					onChange={(font) => onChange({ font })}
				/>
			</View>

			<View className="gap-2">
				<FieldLabel>Line spacing</FieldLabel>
				<Segmented
					options={[
						{ value: 'Original', label: "Book's own" },
						{ value: 'Normal', label: 'Normal' },
						{ value: 'Relaxed', label: 'Relaxed' },
						{ value: 'Loose', label: 'Loose' },
					]}
					value={settings.lineSpacing ?? 'Original'}
					onChange={(lineSpacing) => onChange({ lineSpacing })}
				/>
			</View>

			<View className="gap-2">
				<FieldLabel>Margins</FieldLabel>
				<Segmented
					options={[
						{ value: 'Small', label: 'Small' },
						{ value: 'Medium', label: 'Medium' },
						{ value: 'Large', label: 'Large' },
					]}
					value={settings.margins ?? 'Medium'}
					onChange={(margins) => onChange({ margins })}
				/>
			</View>

			<View className="gap-2">
				<FieldLabel>Layout</FieldLabel>
				<Segmented
					options={[
						{ value: 'pages', label: 'Pages' },
						{ value: 'scroll', label: 'Scroll down' },
					]}
					value={settings.scroll ? 'scroll' : 'pages'}
					onChange={(value) => onChange({ scroll: value === 'scroll' })}
				/>
			</View>

			<Text size="sm" className="text-foreground-muted">
				Saved for this library.
			</Text>
		</>
	)
}
