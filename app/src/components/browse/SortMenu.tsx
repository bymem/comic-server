import { SlidersHorizontal } from 'lucide-react-native'
import type { ReactNode } from 'react'

import { MenuButton, MenuDivider, MenuHeading, MenuItem } from '~/components/MenuButton'
import { Icon } from '~/components/ui'

export type SortValue = 'name' | 'added'

/** The round Options button of a grid or list page: its sort and its actions (Select books, Edit list…). */
export function OptionsMenu({ children }: { children: ReactNode }) {
	return (
		<MenuButton label="Options" size={44} menu={children}>
			<Icon as={SlidersHorizontal} size={20} className="text-foreground" />
		</MenuButton>
	)
}

/** "Sort by" A–Z / Newest inside an OptionsMenu; with `divider`, a line after it before the page's actions. */
export function SortItems({ value, onChange, divider }: { value: SortValue; onChange: (value: SortValue) => void; divider?: boolean }) {
	return (
		<>
			<MenuHeading>Sort by</MenuHeading>
			<MenuItem label="A–Z" checked={value === 'name'} onPress={() => onChange('name')} />
			<MenuItem label="Newest" checked={value === 'added'} onPress={() => onChange('added')} />
			{divider && <MenuDivider />}
		</>
	)
}

/** An OptionsMenu with only the sort: a library, all books, all series. */
export function SortMenu({ value, onChange }: { value: SortValue; onChange: (value: SortValue) => void }) {
	return (
		<OptionsMenu>
			<SortItems value={value} onChange={onChange} />
		</OptionsMenu>
	)
}
