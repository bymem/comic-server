import { BookmarkCheck, BookmarkPlus, Heart, ListPlus } from 'lucide-react-native'
import { useEffect, useState } from 'react'
import { View } from 'react-native'

import { ReadingListPicker } from '~/components/browse/ReadingListPicker'
import { Button, Icon, Text } from '~/components/ui'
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
			<Button variant="outline" size="md" onPress={() => toggle('favorite')} role="checkbox" aria-checked={marks.favorite} className="flex-row gap-2">
				<Icon
					as={Heart}
					size={18}
					className={marks.favorite ? 'text-fill-danger' : 'text-foreground'}
					fill={marks.favorite ? 'currentColor' : 'none'}
				/>
				<Text>Favorite</Text>
			</Button>
			<Button variant="outline" size="md" onPress={() => toggle('wantToRead')} role="checkbox" aria-checked={marks.wantToRead} className="flex-row gap-2">
				<Icon
					as={marks.wantToRead ? BookmarkCheck : BookmarkPlus}
					size={18}
					className={marks.wantToRead ? 'text-foreground-brand' : 'text-foreground'}
				/>
				<Text>Want to read</Text>
			</Button>
			{target === 'book' && (
				<Button variant="outline" size="md" onPress={() => setPicking(true)} className="flex-row gap-2">
					<Icon as={ListPlus} size={18} className="text-foreground" />
					<Text>Add to list</Text>
				</Button>
			)}
			{picking && <ReadingListPicker bookIds={[id]} onClose={() => setPicking(false)} />}
		</View>
	)
}
