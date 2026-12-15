const { getDefaultConfig } = require('expo/metro-config')
const { withNativeWind } = require('nativewind/metro')
const http = require('http')

const config = getDefaultConfig(__dirname)

// Development only: forward /api to the server, so the web app and the API share one origin
// (the login cookies then work exactly like in production, where the server serves the web app).
const apiTarget = process.env.API_PROXY ? new URL(process.env.API_PROXY) : null
if (apiTarget) {
	config.server.enhanceMiddleware = (middleware) => (req, res, next) => {
		if (!req.url.startsWith('/api/')) {
			return middleware(req, res, next)
		}

		const proxied = http.request(
			{
				hostname: apiTarget.hostname,
				port: apiTarget.port || 80,
				path: req.url,
				method: req.method,
				headers: { ...req.headers, 'x-forwarded-host': req.headers.host, 'x-forwarded-proto': 'http' },
			},
			(response) => {
				res.writeHead(response.statusCode, response.headers)
				response.pipe(res)
			},
		)
		proxied.on('error', () => {
			res.writeHead(502)
			res.end('API server not reachable')
		})
		req.pipe(proxied)
	}
}

// TV builds (EXPO_TV=1) take Name.tv.tsx over Name.tsx: TV-only code lives there and never reaches the website or
// the phone app (see TV.md)
if (process.env.EXPO_TV === '1') {
	config.resolver.sourceExts = [...config.resolver.sourceExts.map((ext) => `tv.${ext}`), ...config.resolver.sourceExts]
}

// rem stays a live value (not baked in as 14 px), so the TV can make every Tailwind size larger at runtime (src/lib/tvScale.ts)
module.exports = withNativeWind(config, { input: './global.css', inlineRem: false })
