import { ChevronDown, Plus, Trash2, X } from 'lucide-react-native'
import { useEffect, useState } from 'react'
import { Pressable, ScrollView, View } from 'react-native'

import {
	type SmartListField,
	type SmartListFilterDto,
	type SmartListGroupDto,
	type SmartListJoiner,
	type SmartListRuleDto,
	useSmartListsValues,
} from '~/api/generated'
import { Segmented } from '~/components/Segmented'
import { Sheet } from '~/components/Sheet'
import { Button, Icon, RawInput, Text } from '~/components/ui'
import { fields, fieldSections, newRule, operators } from '~/lib/smartListFields'
import { cn } from '~/lib/utils'

/**
 * The smart-list rule builder (spec 6.4): groups of rules; inside a group the rules are joined by
 * all / any / none, and the groups by all / any. The same builder on every device.
 */
export function RuleBuilder({ filter, onChange }: { filter: SmartListFilterDto; onChange: (filter: SmartListFilterDto) => void }) {
	const groups = filter.groups ?? []
	const [picking, setPicking] = useState<number>()

	const setGroup = (index: number, group: SmartListGroupDto | null) =>
		onChange({ ...filter, groups: group ? groups.map((item, i) => (i === index ? group : item)) : groups.filter((_, i) => i !== index) })

	return (
		<View className="gap-3">
			{groups.length > 1 && (
				<View className="gap-1.5">
					<Text size="sm" className="text-foreground-muted">
						Books must match
					</Text>
					<Segmented
						options={[
							{ value: 'And', label: 'All groups' },
							{ value: 'Or', label: 'Any group' },
						]}
						value={filter.joiner === 'Or' ? 'Or' : 'And'}
						onChange={(joiner) => onChange({ ...filter, joiner })}
					/>
				</View>
			)}

			{groups.map((group, index) => (
				<GroupCard key={index} number={index + 1} group={group} onChange={(next) => setGroup(index, next)} onAddRule={() => setPicking(index)} />
			))}

			<Button variant="outline" onPress={() => setPicking(groups.length)} className="flex-row gap-2 self-start">
				<Icon as={Plus} size={18} className="text-foreground" />
				<Text>{groups.length === 0 ? 'Add a rule' : 'Add a group'}</Text>
			</Button>

			{picking !== undefined && (
				<FieldPicker
					onClose={() => setPicking(undefined)}
					onPick={(field) => {
						const rule = newRule(field)
						if (picking < groups.length) {
							setGroup(picking, { ...groups[picking], rules: [...(groups[picking].rules ?? []), rule] })
						} else {
							onChange({ ...filter, joiner: filter.joiner ?? 'And', groups: [...groups, { joiner: 'And', rules: [rule] }] })
						}
						setPicking(undefined)
					}}
				/>
			)}
		</View>
	)
}

function GroupCard({ number, group, onChange, onAddRule }: { number: number; group: SmartListGroupDto; onChange: (group: SmartListGroupDto | null) => void; onAddRule: () => void }) {
	const rules = group.rules ?? []
	const setRule = (index: number, rule: SmartListRuleDto | null) => {
		const next = rule ? rules.map((item, i) => (i === index ? rule : item)) : rules.filter((_, i) => i !== index)
		// The last rule gone = the group gone
		onChange(next.length === 0 ? null : { ...group, rules: next })
	}

	return (
		<View className="squircle gap-3 rounded-2xl bg-background-surface p-3" role="group" aria-label={`Group ${number}`}>
			<View className="flex-row items-center justify-between gap-2">
				<Text size="sm" className="font-semibold uppercase tracking-wide text-foreground-muted">
					Group {number}
				</Text>
				<Pressable onPress={() => onChange(null)} hitSlop={8} aria-label={`Remove group ${number}`}>
					<Icon as={Trash2} size={18} className="text-foreground-muted" />
				</Pressable>
			</View>
			{rules.length > 1 && (
				<Segmented<NonNullable<SmartListJoiner>>
					options={[
						{ value: 'And', label: 'All of these' },
						{ value: 'Or', label: 'Any of these' },
						{ value: 'Not', label: 'None of these' },
					]}
					value={group.joiner ?? 'And'}
					onChange={(joiner) => onChange({ ...group, joiner })}
				/>
			)}
			{rules.map((rule, index) => (
				<RuleRow key={index} rule={rule} onChange={(next) => setRule(index, next)} />
			))}
			<Pressable onPress={onAddRule} className="min-h-9 flex-row items-center gap-1 self-start" role="button">
				<Icon as={Plus} size={16} className="text-foreground-brand" />
				<Text size="sm" className="text-foreground-brand">
					Add a rule
				</Text>
			</Pressable>
		</View>
	)
}

function RuleRow({ rule, onChange }: { rule: SmartListRuleDto; onChange: (rule: SmartListRuleDto | null) => void }) {
	const [picking, setPicking] = useState(false)
	const info = fields[rule.field!]

	return (
		<View className="squircle gap-2 rounded-xl bg-background p-3" role="group" aria-label={`Rule: ${info.label}`}>
			<View className="flex-row items-center gap-2">
				<Pressable onPress={() => setPicking(true)} className="flex-1 flex-row items-center gap-1" role="button" aria-label={`Field: ${info.label}`}>
					<Text className="font-medium">{info.label}</Text>
					<Icon as={ChevronDown} size={16} className="text-foreground-muted" />
				</Pressable>
				<Pressable onPress={() => onChange(null)} hitSlop={8} aria-label={`Remove rule ${info.label}`}>
					<Icon as={X} size={18} className="text-foreground-muted" />
				</Pressable>
			</View>

			<Chips
				options={operators[info.type]}
				selected={[rule.operator!]}
				onToggle={(operator) => onChange({ ...rule, operator })}
				label="Operator"
			/>

			<ValueEditor rule={rule} onChange={onChange} />

			{picking && (
				<FieldPicker
					onClose={() => setPicking(false)}
					onPick={(field) => {
						onChange(newRule(field))
						setPicking(false)
					}}
				/>
			)}
		</View>
	)
}

function ValueEditor({ rule, onChange }: { rule: SmartListRuleDto; onChange: (rule: SmartListRuleDto) => void }) {
	const info = fields[rule.field!]
	const range = rule.operator === 'Range'

	switch (info.type) {
		case 'text':
			return <RawInput value={rule.text ?? ''} onChangeText={(text) => onChange({ ...rule, text })} placeholder="Text" aria-label="Value" maxLength={200} />
		case 'flag':
			return (
				<Segmented
					options={[
						{ value: 'yes', label: 'Yes' },
						{ value: 'no', label: 'No' },
					]}
					value={rule.flag === false ? 'no' : 'yes'}
					onChange={(value) => onChange({ ...rule, flag: value === 'yes' })}
				/>
			)
		case 'choice':
			return (
				<Chips
					options={info.options!}
					selected={rule.values ?? []}
					onToggle={(value) => {
						const values = rule.values ?? []
						onChange({ ...rule, values: values.includes(value) ? values.filter((item) => item !== value) : [...values, value] })
					}}
					label="Values"
				/>
			)
		case 'list':
			return <ListValues rule={rule} onChange={onChange} />
		case 'number':
			return (
				<View className="flex-row items-center gap-2">
					<NumberInput value={rule.number} onChange={(number) => onChange({ ...rule, number })} label={range ? 'From' : 'Value'} />
					{range && <Text className="text-foreground-muted">to</Text>}
					{range && <NumberInput value={rule.numberTo} onChange={(numberTo) => onChange({ ...rule, numberTo })} label="To" />}
					{info.unit && <Text className="text-foreground-muted">{info.unit}</Text>}
				</View>
			)
		case 'date':
			return (
				<View className="flex-row items-center gap-2">
					<DateInput value={rule.date} onChange={(date) => onChange({ ...rule, date })} label={range ? 'From' : 'Date'} />
					{range && <Text className="text-foreground-muted">to</Text>}
					{range && <DateInput value={rule.dateTo} onChange={(dateTo) => onChange({ ...rule, dateTo })} label="To" />}
				</View>
			)
	}
}

function NumberInput({ value, onChange, label }: { value?: number | null; onChange: (value: number | undefined) => void; label: string }) {
	// Keep what is typed ("1." on the way to "1.5"); the rule gets the number
	const [text, setText] = useState(value == null ? '' : String(value))
	const parse = (input: string) => {
		const parsed = Number.parseFloat(input.replace(',', '.'))
		return Number.isNaN(parsed) ? undefined : parsed
	}
	// Follow the rule when it changes from outside (another field chosen, a rule above removed)
	useEffect(() => {
		setText((current) => (parse(current) === (value ?? undefined) ? current : value == null ? '' : String(value)))
	}, [value])
	return (
		<RawInput
			value={text}
			onChangeText={(next) => {
				setText(next)
				onChange(parse(next))
			}}
			keyboardType="decimal-pad"
			placeholder="0"
			aria-label={label}
			className="w-28"
		/>
	)
}

function DateInput({ value, onChange, label }: { value?: string | null; onChange: (value: string | undefined) => void; label: string }) {
	const [text, setText] = useState(value ?? '')
	const parse = (input: string) => (/^\d{4}-\d{2}-\d{2}$/.test(input.trim()) ? input.trim() : undefined)
	// Follow the rule when it changes from outside
	useEffect(() => {
		setText((current) => (parse(current) === (value ?? undefined) ? current : (value ?? '')))
	}, [value])
	return (
		<RawInput
			value={text}
			onChangeText={(next) => {
				setText(next)
				onChange(parse(next))
			}}
			placeholder="YYYY-MM-DD"
			aria-label={label}
			maxLength={10}
			className="w-36"
		/>
	)
}

/** Names for a list field (writers, tags …): chips, plus a field that suggests names the library has. */
function ListValues({ rule, onChange }: { rule: SmartListRuleDto; onChange: (rule: SmartListRuleDto) => void }) {
	const [search, setSearch] = useState('')
	const values = rule.values ?? []
	const suggestions = useSmartListsValues({ field: rule.field!, search }, { query: { staleTime: 60_000 } })
	const shown = (suggestions.data ?? []).filter((value) => !values.some((item) => item.toLowerCase() === value.toLowerCase())).slice(0, 8)

	const add = (value: string) => {
		const clean = value.trim()
		if (clean && !values.some((item) => item.toLowerCase() === clean.toLowerCase())) {
			onChange({ ...rule, values: [...values, clean] })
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
							<Pressable onPress={() => onChange({ ...rule, values: values.filter((item) => item !== value) })} hitSlop={8} aria-label={`Remove ${value}`}>
								<Icon as={X} size={14} className="text-foreground-muted" />
							</Pressable>
						</View>
					))}
				</View>
			)}
			<RawInput value={search} onChangeText={setSearch} placeholder="Add a name" aria-label="Add a value" onSubmitEditing={() => add(search)} />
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

/** A wrapping row of choices; `selected` are highlighted. */
function Chips<T extends string>({ options, selected, onToggle, label }: { options: { value: T; label: string }[]; selected: T[]; onToggle: (value: T) => void; label: string }) {
	return (
		<View className="flex-row flex-wrap gap-1.5" aria-label={label}>
			{options.map((option) => {
				const on = selected.includes(option.value)
				return (
					<Pressable
						key={option.value}
						onPress={() => onToggle(option.value)}
						className={cn('squircle min-h-8 justify-center rounded-full px-3', on ? 'bg-fill-brand' : 'border border-edge')}
						role="checkbox"
						aria-checked={on}
						aria-label={option.label}
					>
						<Text size="sm" className={cn(on && 'text-foreground-on-fill')}>
							{option.label}
						</Text>
					</Pressable>
				)
			})}
		</View>
	)
}

/** Choose what a rule looks at, by section (Book, Book details, Series, Library). */
function FieldPicker({ onPick, onClose }: { onPick: (field: NonNullable<SmartListField>) => void; onClose: () => void }) {
	return (
		<Sheet title="Choose a field" onClose={onClose} doneLabel="Cancel">
			<ScrollView className="grow-0">
				<View className="gap-4">
					{fieldSections.map((section) => (
						<View key={section.title} className="gap-2">
							<Text size="sm" className="font-semibold uppercase tracking-wide text-foreground-muted">
								{section.title}
							</Text>
							<View className="flex-row flex-wrap gap-2">
								{section.fields.map((field) => (
									<Pressable key={field} onPress={() => onPick(field)} className="squircle rounded-full bg-background-surface px-3 py-1.5" role="button">
										<Text size="sm">{fields[field].label}</Text>
									</Pressable>
								))}
							</View>
						</View>
					))}
				</View>
			</ScrollView>
		</Sheet>
	)
}
