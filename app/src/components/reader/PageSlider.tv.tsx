/** TV (PageSlider.tsx elsewhere): no slider, as it's dragged; the image reader's page strip does its job there. */
export function PageSlider(_: {
	page: number
	pageCount: number
	rtl: boolean
	onChange: (page: number) => void
	format?: (page: number) => string
	onScrub?: (page: number | null) => void
	counter?: boolean
}) {
	return null
}
