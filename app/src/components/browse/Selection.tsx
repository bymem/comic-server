import { CheckCheck, type LucideIcon, SquareCheck, X } from 'lucide-react-native'
import { createContext, useContext, useEffect, useState } from 'react'
import { View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { BatchActionsSheet } from '~/components/browse/BookActions'
import { Frosted } from '~/components/Frosted'
import { MenuItem } from '~/components/MenuButton'
import { Icon, Text } from '~/components/ui'
import { useDesktopLayout } from '~/lib/useDesktopLayout'
import { cn } from '~/lib/utils'
import { useTabBar } from '~/stores/tabBar'
import { Pressable } from '~/components/ui/pressable'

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
	// The tab bar steps aside for the selection bar; back again when done or when the page closes
	useEffect(() => {
		useTabBar.getState().setSelecting(selecting)
		return () => useTabBar.getState().setSelecting(false)
	}, [selecting])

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

/**
 * The bar while selecting, in the phone tab bar's design and place (the tab bar steps aside meanwhile):
 * the count, Select all, Cancel and Actions as the brand-coloured pill. Desktop: the same, centred at the bottom.
 */
function SelectionBar({ count, onSelectAll, onActions, onCancel }: { count: number; onSelectAll?: () => void; onActions: () => void; onCancel: () => void }) {
	const insets = useSafeAreaInsets()
	const desktop = useDesktopLayout()
	return (
		<View
			className={cn('absolute bottom-0 items-center', desktop ? 'inset-x-0 px-4' : 'left-4 right-4')}
			style={{ paddingBottom: Math.max(insets.bottom, 12) }}
			pointerEvents="box-none"
		>
			<Frosted raised className={cn('w-full flex-row items-center gap-1 rounded-full border border-edge p-1.5', desktop && 'max-w-md')} style={{ height: 60 }}>
				<BarIcon icon={X} label="Cancel" onPress={onCancel} />
				<Text className="flex-1 font-semibold" numberOfLines={1}>
					{count === 0 ? 'Select books' : `${count} selected`}
				</Text>
				{onSelectAll && <BarIcon icon={CheckCheck} label="Select all" onPress={onSelectAll} />}
				{/* The tab bar's active-tab pill, in the brand colour: the main action here */}
				<Pressable
					onPress={onActions}
					disabled={count === 0}
					role="button"
					aria-label="Actions"
					className={cn('h-12 items-center justify-center rounded-full bg-fill-brand px-5 web:hover:opacity-90', count === 0 && 'opacity-50')}
				>
					<Text className="font-semibold text-foreground-on-fill">Actions</Text>
				</Pressable>
			</Frosted>
		</View>
	)
}

/** A 48 px icon button inside the selection bar, the size of the tab bar's buttons. */
function BarIcon({ icon, label, onPress }: { icon: LucideIcon; label: string; onPress: () => void }) {
	return (
		<Pressable
			onPress={onPress}
			role="button"
			aria-label={label}
			className="h-12 w-12 items-center justify-center rounded-full active:bg-black/10 web:hover:bg-black/10 dark:active:bg-white/10 dark:web:hover:bg-white/10"
		>
			<Icon as={icon} size={22} className="text-foreground" />
		</Pressable>
	)
}
