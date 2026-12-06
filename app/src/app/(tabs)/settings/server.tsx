import { useEffect, useState } from 'react'
import { ActivityIndicator, Platform, View } from 'react-native'

import { errorMessage } from '~/api/fetcher'
import { type ServerInfoDto, serverUpdateSettings, useServerInfo, useServerSettings } from '~/api/generated'
import { CopyButton } from '~/components/CopyButton'
import { ListGroup, ListRow } from '~/components/List'
import { Screen } from '~/components/Screen'
import { StatTile } from '~/components/StatTile'
import { Button, RawInput, Text } from '~/components/ui'
import { bytes, timeAgo } from '~/lib/format'

/**
 * Settings → Server (admin): what's on the server and what it runs on, and its public address
 * (used in the reader-app setup help).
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
