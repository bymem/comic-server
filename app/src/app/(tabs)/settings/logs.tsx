import { useState } from 'react'
import { ActivityIndicator, View } from 'react-native'

import { errorMessage } from '~/api/fetcher'
import { type LogEntryDto, LogLevel, useLogsList } from '~/api/generated'
import { ListGroup } from '~/components/List'
import { Screen } from '~/components/Screen'
import { Segmented } from '~/components/Segmented'
import { Text } from '~/components/ui'
import { cn } from '~/lib/utils'
import { Pressable } from '~/components/ui/pressable'

const LEVELS = [
	{ value: LogLevel.Error, label: 'Errors' },
	{ value: LogLevel.Warning, label: 'Warnings' },
	{ value: LogLevel.Trace, label: 'All' },
] as const

type Level = (typeof LEVELS)[number]['value']

/**
 * Settings → Logs (admin): the newest server log lines, kept in the server's memory (the last 1,000;
 * a restart clears them). Tap a line with an error to see the details.
 */
export default function LogsScreen() {
	const [level, setLevel] = useState<Level>(LogLevel.Warning)
	const logs = useLogsList({ level, limit: 300 }, { query: { staleTime: 0 } })

	return (
		<Screen title="Logs" backTo="/settings" backLabel="Settings" onRefresh={logs.refetch} refreshing={logs.isRefetching}>
			<Segmented options={LEVELS} value={level} onChange={setLevel} />
			{logs.isLoading && <ActivityIndicator />}
			{logs.isError && <Text className="text-fill-danger">{errorMessage(logs.error)}</Text>}
			{logs.data?.length === 0 && <Text className="text-foreground-muted">Nothing logged since the server started.</Text>}
			{!!logs.data?.length && (
				<ListGroup footer="The newest lines since the server started (at most 1,000).">
					{logs.data.map((entry, index) => (
						<LogLine key={`${entry.time}-${index}`} entry={entry} />
					))}
				</ListGroup>
			)}
		</Screen>
	)
}

function LogLine({ entry }: { entry: LogEntryDto }) {
	const [open, setOpen] = useState(false)
	const error = entry.level === LogLevel.Error || entry.level === LogLevel.Critical
	const warning = entry.level === LogLevel.Warning
	const content = (
		<View className="gap-1 px-4 py-3">
			<View className="flex-row flex-wrap items-baseline gap-x-2">
				<Text size="sm" className={cn('font-semibold', error ? 'text-fill-danger' : warning ? 'text-fill-warning' : 'text-foreground-muted')}>
					{entry.level}
				</Text>
				<Text size="sm" className="text-foreground-muted">
					{entry.time ? new Date(entry.time).toLocaleString() : ''}
				</Text>
				<Text size="sm" className="shrink text-foreground-muted" numberOfLines={1}>
					{entry.category}
				</Text>
			</View>
			<Text selectable>{entry.message}</Text>
			{entry.exception &&
				(open ? (
					<Text size="sm" selectable className="font-mono text-foreground-muted">
						{entry.exception}
					</Text>
				) : (
					<Text size="sm" className="text-foreground-brand">
						Show details
					</Text>
				))}
		</View>
	)
	if (!entry.exception) {
		return content
	}
	return (
		<Pressable onPress={() => setOpen((value) => !value)} aria-expanded={open}>
			{content}
		</Pressable>
	)
}
