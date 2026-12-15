const { getDefaultConfig } = require('expo/metro-config')
const { withNativeWind } = require('nativewind/metro')
const fs = require('fs')
const http = require('http')
const path = require('path')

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

// TV builds take Name.tv.tsx over Name.tsx: TV-only code lives there and never reaches the website or the phone app
// (see TV.md). A TV build is EXPO_TV=1, or an ios/ project made for tvOS: Xcode packs the app's code itself for a real
// Apple TV or a Release build, without EXPO_TV. Only native bundles, never the website's (same bundler, same Mac)
const tvProject = (() => {
	try {
		return /^\s*platform :tvos/m.test(fs.readFileSync(path.join(__dirname, 'ios', 'Podfile'), 'utf8'))
	} catch {
		return false
	}
})()
if (process.env.EXPO_TV === '1' || tvProject) {
	const tvExts = [...config.resolver.sourceExts.map((ext) => `tv.${ext}`), ...config.resolver.sourceExts]
	const resolve = config.resolver.resolveRequest
	config.resolver.resolveRequest = (context, moduleName, platform) => {
		const next = platform === 'web' ? context : { ...context, sourceExts: tvExts }
		return resolve ? resolve(next, moduleName, platform) : next.resolveRequest(next, moduleName, platform)
	}
}

// rem stays a live value (not baked in as 14 px), so the TV can make every Tailwind size larger at runtime (src/lib/tvScale.ts)
module.exports = withNativeWind(config, { input: './global.css', inlineRem: false })
