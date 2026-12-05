import { create } from 'zustand'

import { accountGet, authGetSetupStatus, authLogout, type UserDto } from '~/api/generated'

type Status =
	/** Checking the session on start. */
	| 'loading'
	/** Fresh server without users: show the first-run setup. */
	| 'needsSetup'
	| 'signedOut'
	| 'signedIn'
	/** The server didn't answer. */
	| 'unreachable'

type AuthState = {
	status: Status
	user?: UserDto
	/** True while the first-run setup continues after the admin account was created. */
	onboarding: boolean

	/** Finds out on start whether we're logged in, or the server needs its first-run setup. */
	bootstrap: () => Promise<void>
	signedIn: (user: UserDto, options?: { onboarding?: boolean }) => void
	finishOnboarding: () => void
	/** Local only: the session is gone (logout, or the server rejected it). */
	signedOut: () => void
	logout: () => Promise<void>
}

export const useAuthStore = create<AuthState>((set) => ({
	status: 'loading',
	onboarding: false,

	bootstrap: async () => {
		try {
			const { needsSetup } = await authGetSetupStatus()
			if (needsSetup) {
				set({ status: 'needsSetup' })
				return
			}
		} catch {
			set({ status: 'unreachable' })
			return
		}

		try {
			// The fetcher refreshes an expired session itself; a 401 here means there is none
			set({ status: 'signedIn', user: await accountGet() })
		} catch {
			set({ status: 'signedOut', user: undefined })
		}
	},

	signedIn: (user, options) => set({ status: 'signedIn', user, onboarding: options?.onboarding ?? false }),
	finishOnboarding: () => set({ onboarding: false }),
	signedOut: () => set({ status: 'signedOut', user: undefined, onboarding: false }),

	logout: async () => {
		await authLogout({}).catch(() => undefined)
		set({ status: 'signedOut', user: undefined, onboarding: false })
	},
}))
