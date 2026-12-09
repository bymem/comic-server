import { GalleryHorizontal, GalleryVertical, Minus, Plus } from 'lucide-react-native'
import { Pressable, View } from 'react-native'

import type { EpubSettingsDto } from '~/api/generated'
import { OptionTiles } from '~/components/OptionTiles'
import { epubFonts, epubThemes } from '~/components/reader/epubStyles'
import { Button, Icon, Text } from '~/components/ui'
import { cn } from '~/lib/utils'

type Props = {
	settings: EpubSettingsDto
	onChange: (patch: Partial<EpubSettingsDto>) => void
	/** What "reset to defaults" goes back to; the button is off until they're loaded. */
	defaults?: EpubSettingsDto
}

const minFontSize = 50
const maxFontSize = 300
const fontSizeStep = 10

const fontOptions = [
	{ value: 'Original', label: "Book's own" },
	{ value: 'Serif', label: 'Serif' },
	{ value: 'SansSerif', label: 'Sans serif' },
] as const

// Gap between the sample lines; the book's own spacing is shown as uneven gaps
const lineSpacingOptions = [
	{ value: 'Original', label: "Book's own", gap: [2, 5] },
	{ value: 'Normal', label: 'Normal', gap: [2, 2] },
	{ value: 'Relaxed', label: 'Relaxed', gap: [4, 4] },
	{ value: 'Loose', label: 'Loose', gap: [6, 6] },
] as const

// Space between the sample page's edge and its lines
const marginOptions = [
	{ value: 'Small', label: 'Small', inset: 2 },
	{ value: 'Medium', label: 'Medium', inset: 4 },
	{ value: 'Large', label: 'Large', inset: 6 },
] as const

/**
 * E-book settings (spec 4.4); they apply at once and become this library's defaults for the user (spec 4.7).
 * Each row in its own rounded box: text size as a stepper, the rest as samples with the chosen one in the accent colour.
 */
export function EpubSettingsPanel({ settings, onChange, defaults }: Props) {
	// Off when every setting already matches its default (an unsaved setting counts as the default)
	const atDefaults = !defaults || (Object.keys(defaults) as (keyof EpubSettingsDto)[]).every((key) => (settings[key] ?? defaults[key]) === defaults[key])
	const fontSize = settings.fontSize ?? 100
	const setFontSize = (value: number) => onChange({ fontSize: Math.min(maxFontSize, Math.max(minFontSize, value)) })

	return (
		// Closer together than the sheet's usual spacing: the boxes read as one group, like the comic settings
		<View className="gap-3">
			<View className="squircle flex-row items-center rounded-3xl bg-background-surface px-2 py-1" role="group" aria-label="Text size">
				<Pressable
					onPress={() => setFontSize(fontSize - fontSizeStep)}
					disabled={fontSize <= minFontSize}
					className="h-11 w-14 items-center justify-center active:opacity-60 disabled:opacity-40"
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
					className="h-11 w-14 items-center justify-center active:opacity-60 disabled:opacity-40"
					aria-label="Larger text"
					role="button"
				>
					<Icon as={Plus} size={18} />
				</Pressable>
			</View>

			<OptionTiles
				label="Theme"
				options={(['White', 'Sepia', 'Dark', 'Black'] as const).map((theme) => ({
					value: theme,
					label: theme,
					// The page colour itself; the chosen one gets an accent ring
					sample: (selected: boolean) => (
						<View className={cn('h-6 w-6 rounded-full border', selected ? 'border-2 border-edge-brand' : 'border-edge')} style={{ backgroundColor: epubThemes[theme].backgroundColor }} />
					),
				}))}
				value={settings.theme ?? 'White'}
				onChange={(theme) => onChange({ theme })}
			/>

			<OptionTiles
				label="Font"
				options={fontOptions.map((font) => ({
					...font,
					// "Aa" in the font itself
					sample: (selected: boolean) => (
						<Text className={cn('text-2xl leading-7', selected ? 'text-foreground-brand' : 'text-foreground')} style={{ fontFamily: epubFonts[font.value] ?? undefined }}>
							Aa
						</Text>
					),
				}))}
				value={settings.font ?? 'Original'}
				onChange={(font) => onChange({ font })}
			/>

			<OptionTiles
				label="Line spacing"
				options={lineSpacingOptions.map((option) => ({ ...option, sample: (selected: boolean) => <LinesSample gap={option.gap} selected={selected} /> }))}
				value={settings.lineSpacing ?? 'Original'}
				onChange={(lineSpacing) => onChange({ lineSpacing })}
			/>

			<OptionTiles
				label="Margins"
				options={marginOptions.map((option) => ({ ...option, sample: (selected: boolean) => <PageSample inset={option.inset} selected={selected} /> }))}
				value={settings.margins ?? 'Medium'}
				onChange={(margins) => onChange({ margins })}
			/>

			<OptionTiles
				label="Layout"
				options={[
					{ value: 'pages', label: 'Pages', icon: GalleryHorizontal },
					{ value: 'scroll', label: 'Scroll', icon: GalleryVertical },
				]}
				value={settings.scroll ? 'scroll' : 'pages'}
				onChange={(value) => onChange({ scroll: value === 'scroll' })}
			/>

			<Button variant="ghost" size="sm" className="self-center" onPress={() => defaults && onChange(defaults)} disabled={atDefaults}>
				<Text>Reset to defaults</Text>
			</Button>
		</View>
	)
}

/** Three short lines with the given gaps, for the line spacing options. */
function LinesSample({ gap, selected }: { gap: readonly [number, number]; selected: boolean }) {
	const line = cn('h-0.5 w-6 rounded-full', selected ? 'bg-foreground-brand' : 'bg-foreground')
	return (
		<View className="h-6 justify-center">
			<View className={line} />
			<View className={line} style={{ marginTop: gap[0] }} />
			<View className={line} style={{ marginTop: gap[1] }} />
		</View>
	)
}

/** A small page outline with its lines set in from the edges, for the margin options. */
function PageSample({ inset, selected }: { inset: number; selected: boolean }) {
	const line = cn('h-0.5 rounded-full', selected ? 'bg-foreground-brand' : 'bg-foreground')
	return (
		<View className={cn('h-7 w-6 justify-center gap-1 rounded-sm border', selected ? 'border-foreground-brand' : 'border-foreground')} style={{ paddingHorizontal: inset }}>
			<View className={line} />
			<View className={line} />
			<View className={line} />
		</View>
	)
}
