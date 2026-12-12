import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { ActivityIndicator, Platform, View } from 'react-native'

import { errorMessage } from '~/api/fetcher'
import {
	getServerPanelDetectionQueryKey,
	PanelCpuUse,
	PanelDetectionMode,
	PanelModelState,
	panelsForgetAll,
	type ServerInfoDto,
	serverUpdatePanelDetection,
	serverUpdateSettings,
	useServerInfo,
	useServerPanelDetection,
	useServerSettings,
} from '~/api/generated'
import { CopyButton } from '~/components/CopyButton'
import { ListGroup, ListRow } from '~/components/List'
import { Screen } from '~/components/Screen'
import { Segmented } from '~/components/Segmented'
import { StatTile } from '~/components/StatTile'
import { Button, RawInput, Text } from '~/components/ui'
import { confirm } from '~/lib/confirm'
import { bytes, timeAgo } from '~/lib/format'

/**
 * Settings → Server (admin): what's on the server and what it runs on, its public address
 * (used in the reader-app setup help), and how panels are found for panel by panel reading.
 */
export default function ServerScreen() {
	const info = useServerInfo({ query: { staleTime: 0 } })
	const data = info.data

	return (
		<Screen title="Server" backTo="/settings" backLabel="Settings" onRefresh={info.refetch} refreshing={info.isRefetching}>
			{info.isLoading && <ActivityIndicator />}
			{info.isError && <Text className="text-fill-danger">{errorMessage(info.error)}</Text>}
			{data && (
				<>
					<View className="flex-row flex-wrap gap-3">
						<StatTile label="Libraries" value={(data.libraries ?? 0).toLocaleString()} />
						<StatTile label="Series" value={(data.series ?? 0).toLocaleString()} />
						<StatTile label="Books" value={(data.books ?? 0).toLocaleString()} />
						<StatTile label="Users" value={(data.users ?? 0).toLocaleString()} />
					</View>

					<PublicAddress />

					<PanelDetection />

					<ListGroup title="Storage" footer="Covers and PDF pages are made again when needed if deleted. The database is the part to back up.">
						<ListRow label="Book files" description="Your libraries" value={bytes(data.bookBytes)} />
						<ListRow label="Database" value={bytes(data.databaseBytes)} />
						<ListRow label="Covers" value={bytes(data.thumbnailBytes)} />
						<ListRow label="PDF pages" description="Rendered pages kept for faster reading" value={bytes(data.pageCacheBytes)} />
						<ListRow label="Profile pictures" value={bytes(data.avatarBytes)} />
						<ListRow label="Config folder in total" value={bytes(data.configBytes)} />
					</ListGroup>

					<ListGroup title="About">
						<ListRow label="Version" value={data.version ?? ''} />
						<ListRow label="Running since" value={`${new Date(data.startedAt!).toLocaleString()} (${timeAgo(data.startedAt).replace(' ago', '')})`} />
						<ListRow label="Time zone" description="Scheduled scans run on this clock" value={data.timeZone ?? ''} />
						<ListRow label=".NET" value={data.dotnetVersion ?? ''} />
						<ListRow label="PostgreSQL" value={data.postgresVersion ?? ''} />
						<ListRow label="Debug info" description="For a bug report: server and browser versions" right={<CopyButton text={debugInfo(data)} label="Copy debug info" />} />
					</ListGroup>
				</>
			)}
		</Screen>
	)
}

/** The server's address from outside; reader apps get it in their setup help. Empty = the browser's address. */
function PublicAddress() {
	const settings = useServerSettings()
	const saved = settings.data?.publicUrl ?? ''
	const [value, setValue] = useState(saved)
	const [busy, setBusy] = useState(false)
	const [error, setError] = useState<string>()
	useEffect(() => setValue(saved), [saved])

	const save = async () => {
		setBusy(true)
		setError(undefined)
		try {
			const result = await serverUpdateSettings({ publicUrl: value.trim() || null })
			setValue(result.publicUrl ?? '')
			settings.refetch()
		} catch (e) {
			setError(errorMessage(e))
		} finally {
			setBusy(false)
		}
	}

	return (
		<ListGroup
			title="Public address"
			footer="The address you use from outside your home, e.g. https://comics.example.com. Reader apps get it in their setup help. Leave it empty to use the address in the browser."
		>
			<View className="gap-2 p-4">
				<View className="flex-row gap-2">
					<RawInput
						value={value}
						onChangeText={setValue}
						placeholder={Platform.OS === 'web' ? window.location.origin : 'https://comics.example.com'}
						autoCapitalize="none"
						autoCorrect={false}
						keyboardType="url"
						onSubmitEditing={save}
						aria-label="Public address"
						className="flex-1"
					/>
					<Button variant="brand" onPress={save} disabled={busy || value.trim() === saved}>
						<Text>{busy ? 'Saving…' : 'Save'}</Text>
					</Button>
				</View>
				{error && <Text className="text-fill-danger">{error}</Text>}
			</View>
		</ListGroup>
	)
}

const modeOptions = [
	{ value: PanelDetectionMode.Basic, label: 'Basic' },
	{ value: PanelDetectionMode.BasicThenModel, label: 'Basic, then AI' },
	{ value: PanelDetectionMode.Model, label: 'AI' },
] as const

const modeHelp: Record<PanelDetectionMode, string> = {
	Basic: 'Along the gutters between panels. Instant; pages with dark gutters or art across them are read whole.',
	BasicThenModel: 'Along the gutters, and the AI model for the pages that can’t be read that way. Recommended with AI.',
	Model: 'The AI model for every page. Slowest; the gutters are used where it finds nothing.',
}

const cpuOptions = [
	{ value: PanelCpuUse.Low, label: 'Low' },
	{ value: PanelCpuUse.Medium, label: 'Medium' },
	{ value: PanelCpuUse.High, label: 'High' },
] as const

const cpuHelp: Record<PanelCpuUse, string> = {
	Low: 'One processor core: slowest, leaves the most for everything else.',
	Medium: 'Two processor cores.',
	High: 'Half of the server’s processor cores: quickest.',
}

const modelStateText: Record<PanelModelState, string> = {
	NotDownloaded: 'Not downloaded',
	Downloading: 'Downloading…',
	Ready: 'Ready',
	Failed: 'Download failed',
}

/**
 * How panels are found for panel by panel reading: along the gutters, and optionally by an AI model the server
 * downloads when it is turned on (about 10 MB). Changes save at once and apply to books read in Panels mode from then on.
 */
function PanelDetection() {
	const queryClient = useQueryClient()
	// Asked again while the model downloads, to show when it is ready
	const detection = useServerPanelDetection({
		query: { refetchInterval: (query) => (query.state.data?.modelState === PanelModelState.Downloading ? 2000 : false) },
	})
	const [error, setError] = useState<string>()
	const data = detection.data
	if (!data) {
		return null
	}

	const mode = data.mode ?? PanelDetectionMode.Basic
	const cpuUse = data.cpuUse ?? PanelCpuUse.Medium
	const usesModel = mode !== PanelDetectionMode.Basic

	const save = async (patch: { mode?: PanelDetectionMode; cpuUse?: PanelCpuUse }) => {
		setError(undefined)
		try {
			const result = await serverUpdatePanelDetection({ mode, cpuUse, ...patch })
			queryClient.setQueryData(getServerPanelDetectionQueryKey(), result)
		} catch (e) {
			setError(errorMessage(e))
		}
	}

	const forgetAll = async () => {
		if (!(await confirm('Forget all panels?', 'Every book’s panels are found again, the next time it’s read in Panels mode or found ahead.', 'Forget'))) {
			return
		}

		setError(undefined)
		try {
			await panelsForgetAll()
			queryClient.invalidateQueries({ queryKey: ['/api/v1/panels/status'] })
		} catch (e) {
			setError(errorMessage(e))
		}
	}

	return (
		<ListGroup
			title="Panel detection"
			footer={usesModel ? `AI model: ${data.modelCredits}` : 'Finds the panels for reading panel by panel (Reader settings → Layout → Panels).'}
		>
			<View className="gap-2 p-4">
				<Segmented options={modeOptions} value={mode} onChange={(next) => save({ mode: next })} />
				<Text size="sm" className="text-foreground-muted">
					{modeHelp[mode]}
				</Text>
			</View>
			{usesModel && (
				<>
					<ListRow
						label="AI model"
						description={data.modelState === PanelModelState.Failed ? data.modelError ?? undefined : 'About 10 MB, kept in the config folder. Basic is used until it is ready.'}
						value={modelStateText[data.modelState ?? PanelModelState.NotDownloaded]}
					/>
					<View className="gap-2 p-4">
						<Text size="sm">Processor use</Text>
						<Segmented options={cpuOptions} value={cpuUse} onChange={(next) => save({ cpuUse: next })} />
						<Text size="sm" className="text-foreground-muted">
							{cpuHelp[cpuUse]} One page at a time, only for books read in Panels mode.
						</Text>
					</View>
					{data.modelState === PanelModelState.Failed && (
						<View className="p-4">
							<Button variant="outline" onPress={() => save({})}>
								<Text>Try the download again</Text>
							</Button>
						</View>
					)}
				</>
			)}
			<ListRow
				label="Find all panels again"
				description="Forgets the panels found so far: each book’s are found again when it’s read in Panels mode, or found ahead in a library’s settings."
				right={
					<Button variant="outline" size="sm" onPress={forgetAll}>
						<Text>Forget</Text>
					</Button>
				}
			/>
			{error && <Text className="p-4 text-fill-danger">{error}</Text>}
		</ListGroup>
	)
}

function debugInfo(data: ServerInfoDto): string {
	return [
		'Server:',
		`  Version: ${data.version}`,
		`  .NET: ${data.dotnetVersion}`,
		`  PostgreSQL: ${data.postgresVersion}`,
		`  Time zone: ${data.timeZone}`,
		`  Books: ${data.books}, series: ${data.series}, libraries: ${data.libraries}`,
		'Client:',
		`  ${Platform.OS === 'web' ? navigator.userAgent : Platform.OS}`,
	].join('\n')
}
