import { create } from 'zustand'

import { accountGet, authGetSetupStatus, authLeave, authLogout, authPinUsers, type PinUserDto, type UserDto } from '~/api/generated'
import { installId, isUnlocked, setUnlocked } from '~/lib/installId'

type Status =
	/** Checking the session on start. */
	| 'loading'
	/** Fresh server without users: show the first-run setup. */
	| 'needsSetup'
	/** "Who's reading?": people with a PIN on this device pick themselves (spec 5.3). */
	| 'choosing'
	| 'signedOut'
	| 'signedIn'
	/** The server didn't answer. */
	| 'unreachable'

type AuthState = {
	status: Status
	user?: UserDto
	/** Everyone with a PIN on this device. */
	pinUsers: PinUserDto[]
	/** True while the first-run setup continues after the admin account was created. */
	onboarding: boolean

	/** Finds out on start whether we're logged in, need "Who's reading?", or the server needs its first-run setup. */
	bootstrap: () => Promise<void>
	signedIn: (user: UserDto, options?: { onboarding?: boolean }) => void
	finishOnboarding: () => void
	/** The account changed (e.g. a new profile picture). */
	updateUser: (user: UserDto) => void
	/** Reads who has a PIN on this device again (after setting or removing one). */
	loadPinUsers: () => Promise<void>
	/** "Switch user": back to "Who's reading?" without logging this device out, so the PIN keeps working. */
	switchUser: () => Promise<void>
	/** From "Who's reading?" to the password login, or back. */
	showLogin: () => void
	showChooser: () => void
	/** Local only: the session is gone (logout, or the server rejected it). */
	signedOut: () => void
	logout: () => Promise<void>
}

const fetchPinUsers = () => authPinUsers({ installId: installId() }).catch(() => [] as PinUserDto[])

export const useAuthStore = create<AuthState>((set, get) => ({
	status: 'loading',
	pinUsers: [],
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

		const [pinUsers, user] = await Promise.all([
			fetchPinUsers(),
			// The fetcher refreshes an expired session itself; a 401 here means there is none
			accountGet().catch(() => undefined),
		])

		if (user && !(pinUsers.some((pin) => pin.id === user.id) && !isUnlocked())) {
			setUnlocked(true)
			set({ status: 'signedIn', user, pinUsers })
			return
		}

		// A new launch for someone with a PIN: they (or someone else) pick themselves and enter it
		if (user) {
			await authLeave().catch(() => undefined)
		}
		set({ status: pinUsers.length > 0 ? 'choosing' : 'signedOut', user: undefined, pinUsers })
	},

	signedIn: (user, options) => {
		setUnlocked(true)
		set({ status: 'signedIn', user, onboarding: options?.onboarding ?? false })
	},
	finishOnboarding: () => set({ onboarding: false }),
	updateUser: (user) => set({ user }),

	loadPinUsers: async () => set({ pinUsers: await fetchPinUsers() }),

	switchUser: async () => {
		await authLeave().catch(() => undefined)
		setUnlocked(false)
		const pinUsers = await fetchPinUsers()
		set({ status: pinUsers.length > 0 ? 'choosing' : 'signedOut', user: undefined, pinUsers, onboarding: false })
	},

	showLogin: () => set({ status: 'signedOut' }),
	showChooser: () => set({ status: get().pinUsers.length > 0 ? 'choosing' : 'signedOut' }),

	signedOut: () => set({ status: 'signedOut', user: undefined, onboarding: false }),

	logout: async () => {
		await authLogout({}).catch(() => undefined)
		setUnlocked(false)
		const pinUsers = await fetchPinUsers()
		set({ status: pinUsers.length > 0 ? 'choosing' : 'signedOut', user: undefined, pinUsers, onboarding: false })
	},
}))
