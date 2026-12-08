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
	const setMark = useSetMark()
	const [marks, setMarks] = useState({ favorite, wantToRead })
	const [picking, setPicking] = useState(false)
	useEffect(() => setMarks({ favorite, wantToRead }), [favorite, wantToRead])

	const toggle = async (mark: Mark) => {
		const on = !marks[mark]
		setMarks((current) => ({ ...current, [mark]: on }))
		try {
			await setMark(mark, target, id, on)
		} catch {
			setMarks((current) => ({ ...current, [mark]: !on }))
		}
	}

	return (
		<View className="flex-row flex-wrap gap-2">
			<RoundButton icon={Heart} label="Favorite" checked={marks.favorite} activeClassName="text-fill-danger" fillWhenChecked onPress={() => toggle('favorite')} />
			<RoundButton icon={marks.wantToRead ? BookmarkCheck : BookmarkPlus} label="Want to read" checked={marks.wantToRead} onPress={() => toggle('wantToRead')} />
			{target === 'book' && <RoundButton icon={ListPlus} label="Add to list" onPress={() => setPicking(true)} />}
			{picking && <ReadingListPicker bookIds={[id]} onClose={() => setPicking(false)} />}
		</View>
	)
}
