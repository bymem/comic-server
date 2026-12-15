import { useState } from 'react'
import { View } from 'react-native'

import { errorMessage } from '~/api/fetcher'
import { librariesScan, useAuthSetup, useLibrariesCreate } from '~/api/generated'
import { AuthLayout } from '~/components/AuthLayout'
import { LibraryForm, type LibraryFormValues, libraryFormError, libraryRequest, newLibraryValues } from '~/components/LibraryForm'
import { Button, Input, Text } from '~/components/ui'
import { deviceName, devicePlatform } from '~/lib/deviceName'
import { installId } from '~/lib/installId'
import { useAuthStore } from '~/stores/auth'
import { Pressable } from '~/components/ui/pressable'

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
			setup.mutate({ data: { username, password, deviceName: deviceName(), platform: devicePlatform(), installId: installId() } })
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
			<Button variant="brand" className="h-12 rounded-full" onPress={submit} disabled={!canSubmit}>
				<Text>{setup.isPending ? 'Creating…' : 'Create admin account'}</Text>
			</Button>
		</AuthLayout>
	)
}

function AddLibraryStep() {
	const finishOnboarding = useAuthStore((state) => state.finishOnboarding)
	const [values, setValues] = useState<LibraryFormValues>(newLibraryValues)
	const problem = libraryFormError(values, true)

	const create = useLibrariesCreate({
		mutation: {
			onSuccess: async (library) => {
				// Start the first scan; books appear while it runs
				await librariesScan(library.id!).catch(() => undefined)
				finishOnboarding()
			},
		},
	})

	const submit = () => {
		if (!problem && !create.isPending) {
			create.mutate({ data: { ...libraryRequest(values), path: values.path!, source: values.source } })
		}
	}

	return (
		<AuthLayout
			title="Add your first library"
			description="Pick the folder with your comics, manga or books. You can add more libraries later in Settings."
		>
			<LibraryForm values={values} onChange={setValues} creating />

			{create.isError && <Text className="text-fill-danger">{errorMessage(create.error)}</Text>}

			<View className="items-center gap-1">
				<Button variant="brand" className="h-12 w-full rounded-full" onPress={submit} disabled={!!problem || create.isPending}>
					<Text>{create.isPending ? 'Adding…' : (problem ?? 'Add library and scan')}</Text>
				</Button>
				<Pressable onPress={finishOnboarding} role="button" className="px-3 py-1.5">
					<Text size="sm" className="font-semibold text-foreground-muted">
						Skip for now
					</Text>
				</Pressable>
			</View>
		</AuthLayout>
	)
}
