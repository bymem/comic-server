import { useState } from 'react'
import { ActivityIndicator, View } from 'react-native'

import { errorMessage } from '~/api/fetcher'
import { type AppPasswordDto, accountCreateAppPassword, accountDeleteAppPassword, useAccountListAppPasswords } from '~/api/generated'
import { ListGroup, ListRow } from '~/components/List'
import { Screen } from '~/components/Screen'
import { Button, RawInput, Text } from '~/components/ui'
import { confirm } from '~/lib/confirm'
import { timeAgo } from '~/lib/format'

/**
 * Settings → App passwords (spec 5.8): one password per external reader app (OPDS), so the main
 * password never goes into third-party apps. Each can be revoked on its own.
 */
export default function AppPasswordsScreen() {
	const list = useAccountListAppPasswords()
	const [name, setName] = useState('')
	const [created, setCreated] = useState<{ name: string; password: string }>()
	const [error, setError] = useState<string>()

	const create = async () => {
		if (!name.trim()) {
			return
		}
		setError(undefined)
		try {
			const result = await accountCreateAppPassword({ name: name.trim() })
			setCreated({ name: result.appPassword!.name!, password: result.password! })
			setName('')
			list.refetch()
		} catch (e) {
			setError(errorMessage(e))
		}
	}

	const revoke = async (item: AppPasswordDto) => {
		if (await confirm(`Revoke “${item.name}”?`, 'The app that uses it can no longer log in.', 'Revoke')) {
			await accountDeleteAppPassword(item.id!)
			if (created?.name === item.name) {
				setCreated(undefined)
			}
			list.refetch()
		}
	}

	return (
		<Screen title="App passwords" backTo="/settings" backLabel="Settings">
			<Text className="px-1 text-foreground-muted">
				Reader apps like Panels or Chunky connect with your username and an app password — never your real password. Make one per app, and revoke it if you
				stop using the app.
			</Text>

			{created && (
				<View className="squircle gap-2 rounded-2xl bg-background-surface p-4" aria-live="polite">
					<Text className="font-semibold">Password for “{created.name}”</Text>
					<Text selectable className="font-mono text-2xl tracking-wide" aria-label="New app password">
						{created.password}
					</Text>
					<Text size="sm" className="text-foreground-muted">
						Enter it in the app now. It won't be shown again.
					</Text>
					<View className="flex-row gap-2">
						{typeof navigator !== 'undefined' && navigator.clipboard && (
							<Button variant="outline" size="sm" onPress={() => navigator.clipboard.writeText(created.password)}>
								<Text>Copy</Text>
							</Button>
						)}
						<Button variant="ghost" size="sm" onPress={() => setCreated(undefined)}>
							<Text>Done</Text>
						</Button>
					</View>
				</View>
			)}

			{list.isLoading && <ActivityIndicator />}
			{!!list.data?.length && (
				<ListGroup>
					{list.data.map((item) => (
						<ListRow
							key={item.id}
							label={item.name ?? ''}
							description={`Made ${new Date(item.createdAt!).toLocaleDateString()} · last used ${timeAgo(item.lastUsedAt)}`}
							right={
								<Button variant="ghost" size="sm" onPress={() => revoke(item)} aria-label={`Revoke ${item.name}`}>
									<Text className="text-fill-danger">Revoke</Text>
								</Button>
							}
						/>
					))}
				</ListGroup>
			)}

			<View className="flex-row gap-2">
				<RawInput value={name} onChangeText={setName} placeholder="What's it for? e.g. Panels on iPhone" aria-label="App name" onSubmitEditing={create} className="flex-1" maxLength={64} />
				<Button variant="brand" onPress={create} disabled={!name.trim()}>
					<Text>Create</Text>
				</Button>
			</View>
			{error && <Text className="text-fill-danger">{error}</Text>}
		</Screen>
	)
}
