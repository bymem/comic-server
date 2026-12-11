import { useState } from 'react'
import { Platform } from 'react-native'

import { AuthLayout } from '~/components/AuthLayout'
import { Button, Input, Text } from '~/components/ui'
import { isComicServer, normalizeServerUrl, useServer } from '~/lib/server'
import { useAuthStore } from '~/stores/auth'

/**
 * Apps (iPhone, TV): "Get started" and "Change server" on the login card. The address of the Comic Server
 * to use, checked before it's kept, e.g. http://192.168.1.10:8080. The website never shows it.
 */
export default function ServerScreen() {
	const current = useServer((state) => state.url)
	const serverChosen = useAuthStore((state) => state.serverChosen)
	const showLogin = useAuthStore((state) => state.showLogin)
	const [address, setAddress] = useState(current ?? '')
	const [checking, setChecking] = useState(false)
	const [problem, setProblem] = useState<string>()

	const submit = async () => {
		if (!address.trim() || checking) {
			return
		}
		const url = normalizeServerUrl(address)
		setChecking(true)
		setProblem(undefined)
		const found = await isComicServer(url)
		setChecking(false)
		if (!found) {
			setProblem(`No Comic Server answers at ${url}.`)
			return
		}
		serverChosen(url)
	}

	return (
		<AuthLayout title="Connect to your server" description="The address of your Comic Server, as you'd open it in a browser.">
			<Input
				label="Server address"
				value={address}
				onChangeText={setAddress}
				placeholder="http://192.168.1.10:8080"
				autoCapitalize="none"
				autoCorrect={false}
				keyboardType="url"
				// TV: the keyboard covers the whole screen, so it opens only when the field is picked
				autoFocus={!current && !Platform.isTV}
				onSubmitEditing={submit}
			/>
			{problem && <Text className="text-fill-danger">{problem}</Text>}
			<Button variant="brand" className="h-12 rounded-full" onPress={submit} disabled={!address.trim() || checking}>
				<Text>{checking ? 'Connecting…' : 'Connect'}</Text>
			</Button>
			{/* Back to the server in use ("Change server"), or to the login card ("Get started") */}
			<Button variant="ghost" onPress={() => (current ? serverChosen(current) : showLogin())}>
				<Text>Cancel</Text>
			</Button>
		</AuthLayout>
	)
}
