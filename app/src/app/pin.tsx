import { AuthLayout } from '~/components/AuthLayout'
import { PinForm } from '~/components/PinForm'
import { useAuthStore } from '~/stores/auth'

/** "Set a PIN?" after a password login for someone without one (spec 5.3). */
export default function PinOfferScreen() {
	const finishPinOffer = useAuthStore((state) => state.finishPinOffer)

	return (
		<AuthLayout
			title="Set a PIN?"
			description="With a 4-digit PIN you log in from the login page with a tap on your picture and your PIN, on every device where you've logged in with your password."
		>
			<PinForm onSaved={() => finishPinOffer(true)} onCancel={() => finishPinOffer(false)} cancelLabel="Not now" />
		</AuthLayout>
	)
}
