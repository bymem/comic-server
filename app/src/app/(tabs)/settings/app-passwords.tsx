import { useState } from 'react'
import { ActivityIndicator, View } from 'react-native'

import { errorMessage } from '~/api/fetcher'
import { type AppPasswordDto, accountCreateAppPassword, accountDeleteAppPassword, accountSetOpdsSettings, useAccountListAppPasswords } from '~/api/generated'
import { ListGroup, ListRow, SwitchRow } from '~/components/List'
import { QrCode } from '~/components/QrCode'
import { Screen } from '~/components/Screen'
import { Button, RawInput, Text } from '~/components/ui'
import { confirm } from '~/lib/confirm'
import { timeAgo } from '~/lib/format'
import { useAuthStore } from '~/stores/auth'

/** The OPDS catalogue's address on this server (spec 8.6). */
const opdsAddress = () => `${window.location.origin}/opds/v1.2/catalog`

/** Copy button; browsers only allow the clipboard on https (and localhost). */
function CopyButton({ text, label }: { text: string; label: string }) {
	const [copied, setCopied] = useState(false)
	if (typeof navigator === 'undefined' || !navigator.clipboard) {
		return null
	}
	return (
		<Button
			variant="outline"
			size="sm"
			aria-label={label}
			onPress={() =>
				navigator.clipboard.writeText(text).then(() => {
					setCopied(true)
					setTimeout(() => setCopied(false), 1500)
				})
			}
		>
			<Text>{copied ? 'Copied' : 'Copy'}</Text>
		</Button>
	)
}

/**
 * Settings → App passwords (spec 5.8): one password per external reader app (OPDS), so the main
 * password never goes into third-party apps. Each can be revoked on its own.
 */
export default function AppPasswordsScreen() {
	const list = useAccountListAppPasswords()
	const user = useAuthStore((state) => state.user)
	const updateUser = useAuthStore((state) => state.updateUser)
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
				Reader apps like Panels, Chunky or KOReader connect over OPDS with your username and an app password — never your real password. Make one per app, and revoke it if you
				stop using the app.
			</Text>

			{created && (
				<View className="squircle gap-4 rounded-2xl bg-background-surface p-4" aria-live="polite">
					<Text className="font-semibold">Set up “{created.name}”</Text>
					<Text className="text-foreground-muted">In your reader: Add catalogue → OPDS → paste the address → log in with your username and this password.</Text>
					<View className="flex-row flex-wrap items-start gap-4">
						<View className="squircle overflow-hidden rounded-xl">
							<QrCode value={opdsAddress()} label="QR code of the OPDS address" />
						</View>
						<View className="flex-1 gap-3" style={{ minWidth: 240 }}>
							<Field label="Address" value={opdsAddress()} copyLabel="Copy address" />
							<Field label="Username" value={user?.username ?? ''} />
							<Field label="Password" value={created.password} copyLabel="Copy password" large />
						</View>
					</View>
					<Text size="sm" className="text-foreground-muted">
						The password won't be shown again. Revoke it below if you stop using the app.
					</Text>
					<Button variant="ghost" size="sm" onPress={() => setCreated(undefined)} className="self-start">
						<Text>Done</Text>
					</Button>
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

			<ListGroup title="Reader apps" footer="Off by default: just leafing through pages in a reader app would move your progress too.">
				<SwitchRow
					label="Count pages read in reader apps as progress"
					description="Reading in Panels or KOReader moves your place here too"
					value={user?.opdsPageProgress ?? false}
					onChange={async (pageProgress) => updateUser(await accountSetOpdsSettings({ pageProgress }))}
				/>
			</ListGroup>
		</Screen>
	)
}

function Field({ label, value, copyLabel, large }: { label: string; value: string; copyLabel?: string; large?: boolean }) {
	return (
		<View className="gap-1">
			<Text size="sm" className="font-medium text-foreground-muted">
				{label}
			</Text>
			<View className="flex-row items-center gap-2">
				<Text selectable className={large ? 'font-mono text-2xl tracking-wide' : 'min-w-0 flex-shrink font-mono'} aria-label={large ? 'New app password' : label}>
					{value}
				</Text>
				{copyLabel && <CopyButton text={value} label={copyLabel} />}
			</View>
		</View>
	)
}
