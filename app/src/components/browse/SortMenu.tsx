import { SlidersHorizontal } from 'lucide-react-native'
import type { ReactNode } from 'react'

import { MenuButton } from '~/components/MenuButton'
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
