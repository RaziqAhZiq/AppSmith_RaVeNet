export default {
	// IBKR Flex Query ID (Client Portal > Performance & Reports > Flex Queries). Not a secret.
	// The Flex token is NOT stored here: it lives in the "IBKR Flex" datasource (API key auth).
	flexQueryId: "1747848",

	baseCcy: "SGD",
	startDate: "2025-09-01",

	// Monthly contributions per person (SGD) - from "Joint Assets" tab
	contributions: [
		{ name: "Joint Savings", key: "savings", veron: 100, raziq: 100, emoji: "🐷" },
		{ name: "Investments (IBKR)", key: "ibkr", veron: 200, raziq: 200, emoji: "📈" }
	],

	// Personal pots - from "Veron" and "Raziq" tabs. total = capital + monthly * months
	personal: {
		Veron: {
			asOf: "Jun 2026",
			pots: [
				{ name: "Core", capital: 850, monthly: 100, months: 2 },
				{ name: "AI", capital: 400, monthly: 100, months: 2 },
				{ name: "China", capital: 300, monthly: 50, months: 2 },
				{ name: "Webull", capital: 100, monthly: 0, months: 0 },
				{ name: "Savings", capital: 30000, monthly: 0, months: 0 }
			]
		},
		Raziq: { asOf: "", pots: [] }
	},

	// Big life goals - from "Finances" tab. Set target (SGD) when known.
	goals: [
		{ name: "HDB option fee", group: "HDB Flat", emoji: "🏡", target: 2000, saved: 2000, split: { Veron: 1000, Raziq: 1000 }, source: "Cash" },
		{ name: "Flat cost", group: "HDB Flat", emoji: "🏠", target: null, saved: 0 },
		{ name: "Stamp duty & fees", group: "HDB Flat", emoji: "📜", target: null, saved: 0 },
		{ name: "Renovation", group: "Renovation", emoji: "🛋️", target: null, saved: 0 },
		{ name: "Wedding", group: "Wedding", emoji: "💍", target: null, saved: 0 }
	],

	// Theme buckets for the allocation view
	themes: {
		"Global core": ["VWRA"],
		"Singapore": ["ES3"],
		"Quantum": ["QTUM", "IONQ", "QBTS"],
		"AI & chips": ["NVDA", "ALAB"],
		"Cybersecurity": ["CRWD", "PANW"],
		"Robotics & EV": ["TSLA", "SYM"]
	},

	// Last known IBKR data (IBKR Raw tab, 16 Dec 2026). Used until the first live Flex pull.
	snapshot: {
		reportDate: "20261216",
		nav: 5590.57,
		live: false,
		positions: [
			{ symbol: "ES3", description: "STATE STRT SPDR STRAITS TIME", currency: "SGD", fx: 1, qty: 233, price: 4.825, value: 1124.22, cost: 1247.725401, pnl: -123.500447 },
			{ symbol: "ALAB", description: "ASTERA LABS INC", currency: "USD", fx: 1.301074, qty: 0.1247, price: 187.75, value: 23.41, cost: 49.9496, pnl: -26.537175 },
			{ symbol: "CRWD", description: "CROWDSTRIKE HOLDINGS INC - A", currency: "USD", fx: 1.301074, qty: 0.4792, price: 231.25, value: 110.81, cost: 99.9105, pnl: 10.9045 },
			{ symbol: "IONQ", description: "IONQ INC", currency: "USD", fx: 1.301074, qty: 1.5105, price: 29.3, value: 44.26, cost: 69.9968, pnl: -25.739151 },
			{ symbol: "NVDA", description: "NVIDIA CORP", currency: "USD", fx: 1.301074, qty: 1.2314, price: 118.2153, value: 145.57, cost: 244.9538, pnl: -99.383478 },
			{ symbol: "QBTS", description: "D-WAVE QUANTUM INC", currency: "USD", fx: 1.301074, qty: 2.7045, price: 8.69, value: 23.5, cost: 54.9996, pnl: -31.497496 },
			{ symbol: "QTUM", description: "DEFIANCE QUANTUM ETF", currency: "USD", fx: 1.301074, qty: 2.8392, price: 120.85, value: 343.12, cost: 409.7145, pnl: -66.597184 },
			{ symbol: "SYM", description: "SYMBOTIC INC", currency: "USD", fx: 1.301074, qty: 0.9206, price: 31.75, value: 29.23, cost: 39.996, pnl: -10.76695 },
			{ symbol: "TSLA", description: "TESLA INC", currency: "USD", fx: 1.301074, qty: 0.2021, price: 364.19, value: 73.6, cost: 79.945, pnl: -6.3422 },
			{ symbol: "VWRA", description: "VANG FTSE AW USDA", currency: "USD", fx: 1.301074, qty: 15.1358, price: 174.08, value: 2634.84, cost: 2744.6992, pnl: -109.859108 }
		]
	}
}
