import { router } from 'expo-router'
import { useState } from 'react'

import { errorMessage } from '~/api/fetcher'
import { librariesScan, useLibrariesCreate } from '~/api/generated'
import { LibraryForm, type LibraryFormValues, libraryFormError, libraryRequest, newLibraryValues } from '~/components/LibraryForm'
import { Screen } from '~/components/Screen'
import { Button, Text } from '~/components/ui'

export default function NewLibraryScreen() {
	const [values, setValues] = useState<LibraryFormValues>(newLibraryValues)
	const problem = libraryFormError(values, true)

	const create = useLibrariesCreate({
		mutation: {
			onSuccess: async (library) => {
				// First scan right away; the library page shows its progress
				await librariesScan(library.id!).catch(() => undefined)
				router.replace(`/settings/libraries/${library.id}`)
			},
		},
	})

	const submit = () => {
		if (!problem && !create.isPending) {
			create.mutate({ data: { ...libraryRequest(values), path: values.path!, source: values.source } })
		}
	}

	return (
		<Screen title="Add library" backTo="/settings/libraries" backLabel="Libraries">
			<LibraryForm values={values} onChange={setValues} creating />
			{create.isError && <Text className="text-fill-danger">{errorMessage(create.error)}</Text>}
			<Button variant="brand" onPress={submit} disabled={!!problem || create.isPending}>
				<Text>{create.isPending ? 'Adding…' : (problem ?? 'Add library and scan')}</Text>
			</Button>
		</Screen>
	)
}
