import { create } from 'zustand'

export type Theme = 'system' | 'light' | 'dark'

const key = 'comicserver.theme'

/** Saved per device (web: localStorage, like the install id); every user on the device shares it. */
function saved(): Theme {
	const value = typeof localStorage === 'undefined' ? null : localStorage.getItem(key)
	return value === 'light' || value === 'dark' ? value : 'system'
}

type AppearanceState = {
	theme: Theme
	setTheme: (theme: Theme) => void
}

/** Light, dark or follow the system (Settings → Appearance). */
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
}))
