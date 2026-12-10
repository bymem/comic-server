import { BookmarkCheck, BookmarkPlus, Heart } from 'lucide-react-native'
import { useEffect, useState } from 'react'

import { RoundButton } from '~/components/RoundButton'
import { type Mark, type MarkTarget, useSetMark } from '~/hooks/useMarks'

/**
 * One mark as a round toggle (spec 6.2, 6.3): the heart (Favorite) or the bookmark (Want to read).
 * Shows at once and goes back if the server says no.
 */
export function MarkToggle({ mark, target, id, on = false, size }: { mark: Mark; target: MarkTarget; id: string; on?: boolean; size?: number }) {
	const setMark = useSetMark()
	const [checked, setChecked] = useState(on)
	useEffect(() => setChecked(on), [on])

	const toggle = async () => {
		const next = !checked
		setChecked(next)
		try {
			await setMark(mark, target, id, next)
		} catch {
			setChecked(!next)
		}
	}

	return mark === 'favorite' ? (
		<RoundButton icon={Heart} label="Favorite" checked={checked} activeClassName="text-fill-danger" fillWhenChecked onPress={toggle} size={size} />
	) : (
		<RoundButton icon={checked ? BookmarkCheck : BookmarkPlus} label="Want to read" checked={checked} onPress={toggle} size={size} />
	)
}
