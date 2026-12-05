import { useState } from 'react'
import { View } from 'react-native'

import { errorMessage } from '~/api/fetcher'
import { LibrarySource, LibraryType, librariesScan, useAuthSetup, useLibrariesCreate } from '~/api/generated'
import { AuthLayout } from '~/components/AuthLayout'
import { FolderPicker } from '~/components/FolderPicker'
import { Segmented } from '~/components/Segmented'
import { Button, FieldLabel, Input, Text } from '~/components/ui'
import { webDeviceName } from '~/lib/deviceName'
import { useAuthStore } from '~/stores/auth'

/** First run: create the admin account, then add the first library and start its scan. */
export default function SetupScreen() {
	// Step 2 once the admin exists (onboarding = signed in, setup not finished)
	const onboarding = useAuthStore((state) => state.onboarding)
	return onboarding ? <AddLibraryStep /> : <AdminStep />
}

function AdminStep() {
	const signedIn = useAuthStore((state) => state.signedIn)
	const [username, setUsername] = useState('')
	const [password, setPassword] = useState('')
	const [confirm, setConfirm] = useState('')

	const setup = useAuthSetup({
		mutation: { onSuccess: (response) => response.user && signedIn(response.user, { onboarding: true }) },
	})

	const mismatch = confirm.length > 0 && confirm !== password
	const canSubmit = username && password && password === confirm && !setup.isPending

	const submit = () => {
		if (canSubmit) {
			setup.mutate({ data: { username, password, deviceName: webDeviceName(), platform: 'Web' } })
		}
	}

	return (
		<AuthLayout title="Welcome" description="Create the admin account. You can add more users later in Settings.">
			<Input
				label="Username"
				value={username}
				onChangeText={setUsername}
				autoCapitalize="none"
				autoCorrect={false}
				autoComplete="username"
				autoFocus
			/>
			<Input
				label="Password"
				value={password}
				onChangeText={setPassword}
				secureTextEntry
				autoComplete="new-password"
			/>
			<Input
				label="Repeat password"
				value={confirm}
				onChangeText={setConfirm}
				secureTextEntry
				autoComplete="new-password"
				errorMessage={mismatch ? "The passwords don't match." : undefined}
				onSubmitEditing={submit}
			/>
			{setup.isError && <Text className="text-fill-danger">{errorMessage(setup.error)}</Text>}
			<Button variant="brand" onPress={submit} disabled={!canSubmit}>
				<Text>{setup.isPending ? 'Creating…' : 'Create admin account'}</Text>
			</Button>
		</AuthLayout>
	)
}

const typeOptions = [
	{ value: LibraryType.Comic, label: 'Comics' },
	{ value: LibraryType.Manga, label: 'Manga' },
	{ value: LibraryType.Book, label: 'Books' },
	{ value: LibraryType.Mixed, label: 'Mixed' },
] as const

const sourceOptions = [
	{ value: LibrarySource.Files, label: 'Files' },
	{ value: LibrarySource.ImageFolders, label: 'Image folders' },
] as const

function AddLibraryStep() {
	const finishOnboarding = useAuthStore((state) => state.finishOnboarding)
	const [path, setPath] = useState<string>()
	const [name, setName] = useState('')
	const [type, setType] = useState<LibraryType>(LibraryType.Comic)
	const [source, setSource] = useState<LibrarySource>(LibrarySource.Files)

	const create = useLibrariesCreate({
		mutation: {
			onSuccess: async (library) => {
				// Start the first scan; books appear while it runs
				await librariesScan(library.id!).catch(() => undefined)
				finishOnboarding()
			},
		},
	})

	// The folder name is a good default library name
	const folderName = path?.split('/').filter(Boolean).pop() ?? ''
	const libraryName = name || folderName

	const submit = () => {
		if (path && libraryName && !create.isPending) {
			create.mutate({ data: { name: libraryName, path, type, source } })
		}
	}

	return (
		<AuthLayout title="Add your first library" description="Pick the folder with your comics, manga or books. The server finds new files in it on its own schedule.">
			<View className="gap-1.5">
				<FieldLabel>Folder</FieldLabel>
				<FolderPicker path={path} onChange={setPath} />
			</View>

			<Input label="Name" value={name} onChangeText={setName} placeholder={folderName || 'e.g. Comics'} />

			<View className="gap-1.5">
				<FieldLabel>Type</FieldLabel>
				<Segmented options={typeOptions} value={type} onChange={setType} />
			</View>

			<View className="gap-1.5">
				<FieldLabel>Books are</FieldLabel>
				<Segmented options={sourceOptions} value={source} onChange={setSource} />
				<Text size="sm" className="text-foreground-muted">
					{source === LibrarySource.Files
						? 'Each CBZ, CBR, EPUB or PDF file is a book; each folder is a series.'
						: 'Each folder of images is a book (e.g. a chapter); the folder above it is the series.'}
				</Text>
			</View>

			{create.isError && <Text className="text-fill-danger">{errorMessage(create.error)}</Text>}

			<View className="gap-2">
				<Button variant="brand" onPress={submit} disabled={!path || !libraryName || create.isPending}>
					<Text>{create.isPending ? 'Adding…' : path ? `Add “${libraryName}” and scan` : 'Choose a folder'}</Text>
				</Button>
				<Button variant="ghost" onPress={finishOnboarding}>
					<Text className="text-foreground-muted">Skip for now</Text>
				</Button>
			</View>
		</AuthLayout>
	)
}
