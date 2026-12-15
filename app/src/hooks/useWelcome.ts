import { useState } from 'react'

import type { DeviceUserDto } from '~/api/generated'
import { confirm } from '~/lib/confirm'
import { native, useServer } from '~/lib/server'
import { useAuthStore } from '~/stores/auth'

/** Which sheet is open: someone's PIN, or the password form (with a name filled in, or empty for someone new). */
export type WelcomeSheet = { pin: DeviceUserDto } | { password: string } | null

/**
 * The login page's state, the same on every device (WelcomeScreen.tsx and WelcomeScreen.tv.tsx lay it out):
 * everyone who has logged in here, which sheet is open, and Edit (removing people from this device).
 */
export function useWelcome() {
	const deviceUsers = useAuthStore((state) => state.deviceUsers)
	const forgetUser = useAuthStore((state) => state.forgetUser)
	const picked = useAuthStore((state) => state.loginUsername)
	const changeServer = useAuthStore((state) => state.changeServer)
	// Apps on their first launch: no server yet, so "Get started" (asks for its address) instead of "Sign in"
	const noServer = useServer((state) => native && !state.url)
	const [open, setOpen] = useState<WelcomeSheet>(picked ? { password: picked } : null)
	const [editing, setEditing] = useState(false)

	/** An avatar: its PIN (or the password form without one); in Edit, removing that person from this device. */
	const pick = async (user: DeviceUserDto) => {
		if (editing) {
			if (await confirm(`Remove ${user.username} from this device?`, 'They will need their password to log in here again.', 'Remove')) {
				await forgetUser(user.id!)
			}
			return
		}
		setOpen(user.hasPin ? { pin: user } : { password: user.username ?? '' })
	}

	return { deviceUsers, changeServer, noServer, open, setOpen, editing, setEditing, pick }
}
