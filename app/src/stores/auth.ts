import { create } from 'zustand'

import { accountGet, authDeviceUsers, authForget, authGetSetupStatus, authLeave, authLogout, type DeviceUserDto, type UserDto } from '~/api/generated'
import { declinePin, installId, isUnlocked, pinDeclined, setUnlocked } from '~/lib/installId'

type Status =
	/** Checking the session on start. */
	| 'loading'
	/** Fresh server without users: show the first-run setup. */
	| 'needsSetup'
	/** "Who's reading?": everyone this device remembers picks themselves (spec 5.3). */
	| 'choosing'
	| 'signedOut'
	/** Logged in with the password and no PIN yet: "Set a PIN?" before the app. */
	| 'offeringPin'
	| 'signedIn'
	/** The server didn't answer. */
	| 'unreachable'

type AuthState = {
	status: Status
	user?: UserDto
	/** Everyone who logged in on this device with their password ("Who's reading?"). */
	deviceUsers: DeviceUserDto[]
	/** Username filled in on the login screen (picked on "Who's reading?" without a PIN). */
	loginUsername?: string
	/** True while the first-run setup continues after the admin account was created. */
	onboarding: boolean

	/** Finds out on start whether we're logged in, need "Who's reading?", or the server needs its first-run setup. */
	bootstrap: () => Promise<void>
	/** Logged in. `passwordLogin` offers a PIN to someone who has none. */
	signedIn: (user: UserDto, options?: { onboarding?: boolean; passwordLogin?: boolean }) => void
	finishOnboarding: () => void
	/** "Set a PIN?" is done: saved (`saved`) or "Not now" (remembered on this browser). */
	finishPinOffer: (saved: boolean) => void
	/** The account changed (e.g. a new profile picture or PIN). */
	updateUser: (user: UserDto) => void
	/** Reads who this device remembers again. */
	loadDeviceUsers: () => Promise<void>
	/** From "Who's reading?" to the password login (optionally for someone picked there), or back. */
	showLogin: (username?: string) => void
	showChooser: () => void
	/** "Remove from this device" on "Who's reading?". */
	forgetUser: (userId: string) => Promise<void>
	/** Local only: the session is gone (the server rejected it). */
	signedOut: () => void
	/** Logs out (also "Switch user"): the device still remembers the user, so it's back to "Who's reading?". */
	logout: () => Promise<void>
}

const fetchDeviceUsers = () => authDeviceUsers({ installId: installId() }).catch(() => [] as DeviceUserDto[])

export const useAuthStore = create<AuthState>((set, get) => ({
	status: 'loading',
	deviceUsers: [],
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

		const [deviceUsers, user] = await Promise.all([
			fetchDeviceUsers(),
			// The fetcher refreshes an expired session itself; a 401 here means there is none
			accountGet().catch(() => undefined),
		])

		// Someone with a PIN enters it on every launch; without a PIN they stay logged in
		const usesPin = deviceUsers.some((item) => item.id === user?.id && item.hasPin)
		if (user && (!usesPin || isUnlocked())) {
			setUnlocked(true)
			set({ status: 'signedIn', user, deviceUsers })
			return
		}

		if (user) {
			await authLeave().catch(() => undefined)
		}
		set({ status: deviceUsers.length > 0 ? 'choosing' : 'signedOut', user: undefined, deviceUsers })
	},

	signedIn: (user, options) => {
		setUnlocked(true)
		const offerPin = !!options?.passwordLogin && !user.hasPin && !pinDeclined(user.id!)
		set({ status: offerPin ? 'offeringPin' : 'signedIn', user, onboarding: options?.onboarding ?? false, loginUsername: undefined })
	},
	finishOnboarding: () => set({ onboarding: false }),
	finishPinOffer: (saved) => {
		const user = get().user
		if (user && !saved) {
			declinePin(user.id!)
		}
		set({ status: 'signedIn', user: user && saved ? { ...user, hasPin: true } : user })
	},
	updateUser: (user) => set({ user }),

	loadDeviceUsers: async () => set({ deviceUsers: await fetchDeviceUsers() }),

	showLogin: (username) => set({ status: 'signedOut', loginUsername: username }),
	showChooser: () => set({ status: get().deviceUsers.length > 0 ? 'choosing' : 'signedOut', loginUsername: undefined }),

	forgetUser: async (userId) => {
		await authForget({ installId: installId(), userId })
		const deviceUsers = await fetchDeviceUsers()
		set({ deviceUsers, status: deviceUsers.length > 0 ? 'choosing' : 'signedOut' })
	},

	signedOut: () => set({ status: 'signedOut', user: undefined, onboarding: false }),

	logout: async () => {
		await authLogout({}).catch(() => undefined)
		setUnlocked(false)
		const deviceUsers = await fetchDeviceUsers()
		set({ status: deviceUsers.length > 0 ? 'choosing' : 'signedOut', user: undefined, deviceUsers, onboarding: false, loginUsername: undefined })
	},
}))
