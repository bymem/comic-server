import { useColorScheme as useActiveScheme, vars } from 'nativewind'
import { useEffect } from 'react'
import { Platform } from 'react-native'

import { type Accent, useAppearanceStore } from '~/stores/appearance'

type Palette = {
	/** Buttons, active tab, progress bars. White text sits on it. */
	fill: string
	/** Hover/pressed fill, per theme (lighter in dark mode, darker in light mode). */
	hover: { light: string; dark: string }
	/** Links and highlighted text, per theme (needs more contrast on white). */
	text: { light: string; dark: string }
	/** Edges (hovered covers, focused fields). */
	edge: string
}

/** The accent colours to choose from (Settings → Appearance). Red is the default. */
export const accents: Record<Accent, { label: string } & Palette> = {
	red: {
		label: 'Red',
		fill: '#e0313a',
		hover: { light: '#c4232c', dark: '#f04a52' },
		text: { light: '#cf2a33', dark: '#ff5c63' },
		edge: '#e0313a',
	},
	copper: {
		label: 'Copper',
		fill: '#c48259',
		hover: { light: '#a9663c', dark: '#cf9977' },
		text: { light: '#a9663c', dark: '#d49a74' },
		edge: '#cf9977',
	},
	violet: {
		label: 'Violet',
		fill: '#7c5cff',
		hover: { light: '#6847f0', dark: '#937aff' },
		text: { light: '#6a4ae6', dark: '#a38fff' },
		edge: '#8f76ff',
	},
	teal: {
		label: 'Teal',
		fill: '#0d9488',
		hover: { light: '#0f766e', dark: '#14b8a6' },
		text: { light: '#0f766e', dark: '#2dd4bf' },
		edge: '#14b8a6',
	},
}

/** The current accent's fill colour, for things drawn in JS (the glow at the top of pages). */
export function useAccentColor(): string {
	return accents[useAppearanceStore((state) => state.accent)].fill
}

/** The brand tokens (global.css) for the chosen accent and theme. */
function accentVars(accent: Accent, dark: boolean): Record<string, string> {
	const palette = accents[accent]
	const scheme = dark ? 'dark' : 'light'
	return {
		'--fill-brand': palette.fill,
		'--fill-brand-hover': palette.hover[scheme],
		// 15 % of the fill, for tinted backgrounds
		'--fill-brand-secondary': `${palette.fill}26`,
		'--foreground-brand': palette.text[scheme],
		'--edge-brand': palette.edge,
	}
}

/**
 * Applies the chosen accent. Web: on the page root, so sheets and dialogs (rendered outside the app's
 * views) get it too. Native: returns a style to put on the root view.
 */
export function useAccent() {
	const accent = useAppearanceStore((state) => state.accent)
	const { colorScheme } = useActiveScheme()
	const values = accentVars(accent, colorScheme === 'dark')

	useEffect(() => {
		if (Platform.OS !== 'web') {
			return
		}
		for (const [name, value] of Object.entries(values)) {
			document.documentElement.style.setProperty(name, value)
		}
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [accent, colorScheme])

	return Platform.OS === 'web' ? undefined : vars(values)
}
