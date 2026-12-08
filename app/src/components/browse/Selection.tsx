import { SquareCheck } from 'lucide-react-native'
import { createContext, useContext, useState } from 'react'
import { View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { BatchActionsSheet } from '~/components/browse/BookActions'
import { MenuItem } from '~/components/MenuButton'
import { Button, Text } from '~/components/ui'
import { useDesktopLayout } from '~/lib/useDesktopLayout'

type Selection = {
	selecting: boolean
	selected: Set<string>
	toggle: (bookId: string) => void
}

const SelectionContext = createContext<Selection>({ selecting: false, selected: new Set(), toggle: () => {} })

/** Whether book cards are being picked (select mode), and which. Cards read this instead of opening. */
export function useSelectionContext() {
	return useContext(SelectionContext)
}

/** Wraps a grid in select mode: `<SelectionProvider value={selection.value}>`. */
export const SelectionProvider = SelectionContext.Provider

/**
 * Select mode for a book grid (spec 6.6): the screen puts SelectMenuItem in its "…" menu, wraps its grid in
 * SelectionProvider with `value`, and shows `bar` under it (count, Select all, Cancel, Actions).
 */
export function useSelection() {
	const [selecting, setSelecting] = useState(false)
	const [selected, setSelected] = useState<Set<string>>(new Set())
	const [acting, setActing] = useState(false)
	// The grid's books when select mode started, for "Select all"
	const [allIds, setAllIds] = useState<string[]>([])

	const toggle = (bookId: string) =>
		setSelected((current) => {
			const next = new Set(current)
			if (!next.delete(bookId)) {
				next.add(bookId)
			}
			return next
		})

	const cancel = () => {
		setSelecting(false)
		setSelected(new Set())
		setActing(false)
	}

	return {
		value: { selecting, selected, toggle } as Selection,
		selecting,
		count: selected.size,
		start: (bookIds: string[]) => {
			setAllIds(bookIds)
			setSelecting(true)
		},
		cancel,
		bar: selecting ? (
			<>
				<SelectionBar
					count={selected.size}
					onSelectAll={allIds.length > 0 && selected.size < allIds.length ? () => setSelected(new Set(allIds)) : undefined}
					onActions={() => setActing(true)}
					onCancel={cancel}
				/>
				{acting && <BatchActionsSheet bookIds={[...selected]} onClose={() => setActing(false)} onDone={cancel} />}
			</>
		) : null,
	}
}

/** "Select books" for a page's "…" menu: starts select mode (hidden while selecting or with no books). */
export function SelectMenuItem({ selection, allIds }: { selection: ReturnType<typeof useSelection>; allIds: string[] }) {
	if (allIds.length === 0 || selection.selecting) {
		return null
	}
	return <MenuItem icon={SquareCheck} label="Select books" onPress={() => selection.start(allIds)} />
}

/** Floating bar at the bottom while selecting: how many, and the actions. */
function SelectionBar({ count, onSelectAll, onActions, onCancel }: { count: number; onSelectAll?: () => void; onActions: () => void; onCancel: () => void }) {
	const insets = useSafeAreaInsets()
	const desktop = useDesktopLayout()
	// Phones: above the floating tab bar and Search button, which would cover it
	const bottom = Math.max(insets.bottom, 12) + (desktop ? 0 : 72)
	return (
		<View className="absolute inset-x-0 bottom-0 items-center px-4" style={{ paddingBottom: bottom }} pointerEvents="box-none">
			<View className="squircle w-full max-w-md flex-row items-center gap-3 rounded-2xl border border-edge bg-background p-2 pl-4 shadow-lg">
				<Text className="flex-1 font-medium">{count === 0 ? 'Tap books to select them' : count === 1 ? '1 book selected' : `${count} books selected`}</Text>
				{onSelectAll && (
					<Button variant="ghost" size="sm" onPress={onSelectAll}>
						<Text>Select all</Text>
					</Button>
				)}
				<Button variant="ghost" size="sm" onPress={onCancel}>
					<Text>Cancel</Text>
				</Button>
				<Button variant="brand" size="sm" onPress={onActions} disabled={count === 0}>
					<Text>Actions</Text>
				</Button>
			</View>
		</View>
	)
}
