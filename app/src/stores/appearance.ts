import { create } from 'zustand'

export type Theme = 'system' | 'light' | 'dark'
export type Accent = 'red' | 'copper' | 'violet' | 'teal'

const key = 'comicserver.theme'
const accentKey = 'comicserver.accent'

/** Saved per device (web: localStorage, like the install id); every user on the device shares it. */
function saved(): Theme {
	const value = typeof localStorage === 'undefined' ? null : localStorage.getItem(key)
	return value === 'light' || value === 'dark' ? value : 'system'
}

function savedAccent(): Accent {
	const value = typeof localStorage === 'undefined' ? null : localStorage.getItem(accentKey)
	return value === 'copper' || value === 'violet' || value === 'teal' ? value : 'red'
}

type AppearanceState = {
	theme: Theme
	setTheme: (theme: Theme) => void
	/** The brand colour (buttons, active tab, links); see lib/accent.ts. */
	accent: Accent
	setAccent: (accent: Accent) => void
}

/** Light, dark or follow the system, and the accent colour (Settings → Appearance). */
export const useAppearanceStore = create<AppearanceState>((set) => ({
	theme: saved(),
	setTheme: (theme) => {
		if (typeof localStorage !== 'undefined') {
			if (theme === 'system') {
				localStorage.removeItem(key)
			} else {
				localStorage.setItem(key, theme)
			}
		}
		set({ theme })
	},
	accent: savedAccent(),
	setAccent: (accent) => {
		if (typeof localStorage !== 'undefined') {
			localStorage.setItem(accentKey, accent)
		}
		set({ accent })
	},
}))
