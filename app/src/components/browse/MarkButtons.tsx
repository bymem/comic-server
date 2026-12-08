import { BookmarkCheck, BookmarkPlus, Heart, ListPlus } from 'lucide-react-native'
import { useEffect, useState } from 'react'
import { View } from 'react-native'

import { ReadingListPicker } from '~/components/browse/ReadingListPicker'
import { RoundButton } from '~/components/RoundButton'
import { type Mark, type MarkTarget, useSetMark } from '~/hooks/useMarks'

type Props = {
	target: MarkTarget
	id: string
	favorite?: boolean
	wantToRead?: boolean
}

/**
 * The heart, "Want to read" and (books) "Add to list" buttons on a book or series page (spec 6.2, 6.3, 6.5).
 * Toggles show at once and go back if the server says no.
 */
export function MarkButtons({ target, id, favorite = false, wantToRead = false }: Props) {
	const [picking, setPicking] = useState(false)
	return (
		<View className="flex-row flex-wrap gap-2">
			<MarkToggle mark="favorite" target={target} id={id} on={favorite} />
			<MarkToggle mark="wantToRead" target={target} id={id} on={wantToRead} />
			{target === 'book' && <RoundButton icon={ListPlus} label="Add to list" onPress={() => setPicking(true)} />}
			{picking && <ReadingListPicker bookIds={[id]} onClose={() => setPicking(false)} />}
		</View>
	)
}

/** One mark as a round toggle: the heart (Favorite) or the bookmark (Want to read); `caption` shows its name under it. */
export function MarkToggle({ mark, target, id, on = false, caption }: { mark: Mark; target: MarkTarget; id: string; on?: boolean; caption?: boolean }) {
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
		<RoundButton icon={Heart} label="Favorite" caption={caption} checked={checked} activeClassName="text-fill-danger" fillWhenChecked onPress={toggle} />
	) : (
		<RoundButton icon={checked ? BookmarkCheck : BookmarkPlus} label="Want to read" caption={caption} checked={checked} onPress={toggle} />
	)
}
