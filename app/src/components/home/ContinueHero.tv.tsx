import { router } from 'expo-router'
import { ScrollView, View } from 'react-native'

import type { BookDto } from '~/api/generated'
import { HeroCard } from '~/components/home/HeroCard'
import { TVFocusArea } from '~/components/TVFocusArea'
import { TVFirstFocus } from '~/lib/tvFirstFocus'
import { remSize, tv } from '~/lib/tvScale'

/** Room between the covers (as on phones, before the TV's scale). */
const gap = 24

/**
 * TV (ContinueHero.tsx elsewhere): Home's top, the books being read as big covers in a row from the left, in line
 * with the page. The remote moves along them and the row scrolls with it; the book the remote is on is the page's
 * backdrop (`onActive`). Pressing a cover continues reading.
 */
export function ContinueHero({ books, onActive }: { books: BookDto[]; onActive: (book: BookDto) => void }) {
	if (books.length === 0) {
		return null
	}
	const side = 1.5 * remSize
	return (
		<View className="-mx-6" aria-label="Continue reading">
			{/* One focus area the width of the screen: Up/Down reach the row from anywhere (see CoverRow) */}
			<TVFocusArea>
				<ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: tv(gap), paddingHorizontal: side, paddingVertical: tv(12) }}>
					{books.map((book, at) => (
						// The page opens with the remote on the first book
						<TVFirstFocus key={book.id} when={at === 0}>
							<HeroCard book={book} width={tv(220)} active compact onFocus={() => onActive(book)} onPress={() => router.push(`/read/${book.id}`)} />
						</TVFirstFocus>
					))}
				</ScrollView>
			</TVFocusArea>
		</View>
	)
}
