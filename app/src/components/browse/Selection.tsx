import { createContext, useContext, useState } from 'react'
import { View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { BatchActionsSheet } from '~/components/browse/BookActions'
import { Button, Text } from '~/components/ui'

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
 * Select mode for a book grid (spec 6.6): the screen puts SelectButtons in its header, wraps its grid in
 * SelectionProvider with `value`, and shows `bar` under it.
 */
export function useSelection() {
	const [selecting, setSelecting] = useState(false)
	const [selected, setSelected] = useState<Set<string>>(new Set())
	const [acting, setActing] = useState(false)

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
		start: () => setSelecting(true),
		selectAll: (bookIds: string[]) => setSelected(new Set(bookIds)),
		cancel,
		bar: selecting ? (
			<>
				<SelectionBar count={selected.size} onActions={() => setActing(true)} onCancel={cancel} />
				{acting && <BatchActionsSheet bookIds={[...selected]} onClose={() => setActing(false)} onDone={cancel} />}
			</>
		) : null,
	}
}

/** The header buttons: Select, or Select all / Cancel while selecting. */
export function SelectButtons({ selection, allIds }: { selection: ReturnType<typeof useSelection>; allIds: string[] }) {
	if (allIds.length === 0) {
		return null
	}
	if (!selection.selecting) {
		return (
			<Button variant="ghost" size="sm" onPress={selection.start}>
				<Text className="text-foreground-brand">Select</Text>
			</Button>
		)
	}
	return (
		<View className="flex-row">
			<Button variant="ghost" size="sm" onPress={() => selection.selectAll(allIds)}>
				<Text className="text-foreground-brand">Select all</Text>
			</Button>
			<Button variant="ghost" size="sm" onPress={selection.cancel}>
				<Text className="text-foreground-brand">Cancel</Text>
			</Button>
		</View>
	)
}

/** Floating bar at the bottom while selecting: how many, and the actions. */
function SelectionBar({ count, onActions, onCancel }: { count: number; onActions: () => void; onCancel: () => void }) {
	const insets = useSafeAreaInsets()
	return (
		<View className="absolute inset-x-0 bottom-0 items-center px-4" style={{ paddingBottom: Math.max(insets.bottom, 12) }} pointerEvents="box-none">
			<View className="squircle w-full max-w-md flex-row items-center gap-3 rounded-2xl border border-edge bg-background p-2 pl-4 shadow-lg">
				<Text className="flex-1 font-medium">{count === 0 ? 'Tap books to select them' : count === 1 ? '1 book selected' : `${count} books selected`}</Text>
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
