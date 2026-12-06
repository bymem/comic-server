import QRCode from 'qrcode'
import { useMemo } from 'react'
import Svg, { Path, Rect } from 'react-native-svg'

/** A QR code drawn as one SVG path (black on white, so phone cameras read it in dark mode too). */
export function QrCode({ value, size = 160, label }: { value: string; size?: number; label?: string }) {
	const { path, count } = useMemo(() => {
		const { modules } = QRCode.create(value, { errorCorrectionLevel: 'M' })
		let d = ''
		for (let y = 0; y < modules.size; y++) {
			for (let x = 0; x < modules.size; x++) {
				if (modules.get(x, y)) {
					d += `M${x} ${y}h1v1h-1z`
				}
			}
		}
		return { path: d, count: modules.size }
	}, [value])

	// A 2-module quiet zone around the code
	const view = count + 4
	return (
		<Svg width={size} height={size} viewBox={`-2 -2 ${view} ${view}`} aria-label={label} role="img">
			<Rect x={-2} y={-2} width={view} height={view} fill="#ffffff" />
			<Path d={path} fill="#000000" />
		</Svg>
	)
}
