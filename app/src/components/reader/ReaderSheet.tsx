import type { ReactNode } from 'react'
import { ScrollView } from 'react-native'

import { Sheet } from '~/components/Sheet'

/** A panel over the reader (settings, bookmarks, contents): the glass sheet docked to the bottom, scrolling when it's long. */
export function ReaderSheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
	return (
		<Sheet title={title} onClose={onClose} docked>
			{/* Out to the sheet's edges, so rows line up as on a page; padded back in */}
			<ScrollView className="-mx-5 grow-0 tablet:-mx-6 desktop:-mx-5" contentContainerClassName="gap-5 px-5 pb-1 tablet:px-6 desktop:px-5" keyboardShouldPersistTaps="handled">
				{children}
			</ScrollView>
		</Sheet>
	)
}
