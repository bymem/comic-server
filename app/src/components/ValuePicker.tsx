import { X } from 'lucide-react-native'
import { useState } from 'react'
import { View } from 'react-native'

import { type SmartListField, useSmartListsValues } from '~/api/generated'
import { Icon, RawInput, Text } from '~/components/ui'
import { Pressable } from '~/components/ui/pressable'

type Props = {
	/** Which names it suggests (genres, writers, publishers …): the ones the library has. */
	field: SmartListField
	values: string[]
	onChange: (values: string[]) => void
	placeholder?: string
}

/** Chosen names as chips with an ✕, plus a field that suggests names the library has (smart-list rules, browse filters). */
export function ValuePicker({ field, values, onChange, placeholder = 'Add a name' }: Props) {
	const [search, setSearch] = useState('')
	const suggestions = useSmartListsValues({ field, search }, { query: { staleTime: 60_000 } })
	const shown = (suggestions.data ?? []).filter((value) => !values.some((item) => item.toLowerCase() === value.toLowerCase())).slice(0, 8)

	const add = (value: string) => {
		const clean = value.trim()
		if (clean && !values.some((item) => item.toLowerCase() === clean.toLowerCase())) {
			onChange([...values, clean])
		}
		setSearch('')
	}

	return (
		<View className="gap-2">
			{values.length > 0 && (
				<View className="flex-row flex-wrap gap-2">
					{values.map((value) => (
						<View key={value} className="squircle flex-row items-center gap-1 rounded-full bg-background-surface px-3 py-1">
							<Text size="sm">{value}</Text>
							<Pressable onPress={() => onChange(values.filter((item) => item !== value))} hitSlop={8} aria-label={`Remove ${value}`}>
								<Icon as={X} size={14} className="text-foreground-muted" />
							</Pressable>
						</View>
					))}
				</View>
			)}
			<RawInput value={search} onChangeText={setSearch} placeholder={placeholder} aria-label={placeholder} onSubmitEditing={() => add(search)} />
			{shown.length > 0 && (
				<View className="flex-row flex-wrap gap-2">
					{shown.map((value) => (
						<Pressable key={value} onPress={() => add(value)} className="squircle rounded-full border border-edge px-3 py-1" role="button" aria-label={`Add ${value}`}>
							<Text size="sm">+ {value}</Text>
						</Pressable>
					))}
				</View>
			)}
		</View>
	)
}
