import { SlidersHorizontal } from 'lucide-react-native'

import { MenuButton, MenuHeading, MenuItem } from '~/components/MenuButton'
import { Icon } from '~/components/ui'

export type SortValue = 'name' | 'added'

/** The round Options button of a cover-grid page (a library, all books, all series): sort A–Z or newest first. */
export function SortMenu({ value, onChange }: { value: SortValue; onChange: (value: SortValue) => void }) {
	return (
		<MenuButton
			label="Options"
			size={44}
			menu={
				<>
					<MenuHeading>Sort by</MenuHeading>
					<MenuItem label="A–Z" checked={value === 'name'} onPress={() => onChange('name')} />
					<MenuItem label="Newest" checked={value === 'added'} onPress={() => onChange('added')} />
				</>
			}
		>
			<Icon as={SlidersHorizontal} size={20} className="text-foreground" />
		</MenuButton>
	)
}
