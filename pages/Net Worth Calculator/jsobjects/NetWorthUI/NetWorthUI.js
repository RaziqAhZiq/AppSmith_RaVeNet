export default {
	busy: false,
	error: "",

	riskOptions: [
		{ label: "Auto", value: "" },
		{ label: "Stabilize", value: "Stabilize" },
		{ label: "Conservative", value: "Conservative" },
		{ label: "Balanced", value: "Balanced" },
		{ label: "Growth", value: "Growth" },
		{ label: "Aggressive", value: "Aggressive" }
	],

	months() { return Number(appsmith.store.nwMonths ?? 36); },
	risk() { return appsmith.store.nwRisk ?? ""; },
	income() { return appsmith.store.nwIncome ?? ""; },
	sleep(ms) { return new Promise(r => setTimeout(r, ms)); },

	// Ask the HF model for suggestions + forecast
	async run() {
		this.busy = true;
		this.error = "";
		try {
			await Promise.all([HF_Suggest.run(), HF_Forecast.run()]);
		} catch (e) {
			this.error = "Forecast model is asleep or offline, showing local estimates.";
		} finally {
			this.busy = false;
		}
	},

	// Every click/edit in the view lands here
	async handle(a) {
		if (!a || !a.type) return;
		const p = a.payload || {};
		const isAsset = p.kind === "asset";
		switch (a.type) {
			case "ready": AssetStore.init(); break;
			case "addAsset": AssetStore.addAsset(); return;
			case "addLiability": AssetStore.addLiability(); return;
			case "editRow":
				isAsset ? AssetStore.setAssetById(p.id, p.key, p.value) : AssetStore.setLiabilityById(p.id, p.key, p.value);
				if (p.key === "name") return;
				break;
			case "removeRow":
				isAsset ? AssetStore.removeAssetById(p.id) : AssetStore.removeLiabilityById(p.id);
				break;
			case "risk": await storeValue("nwRisk", p.value); break;
			case "months": await storeValue("nwMonths", Number(p.value)); break;
			case "income": await storeValue("nwIncome", p.value); break;
			case "rerun": break;
			default: return;
		}
		await this.sleep(80);
		await this.run();
	},

	// Local fallback when the HF model has no data
	localSeries(nw, monthlyIn, ear, months) {
		const r = Math.pow(1 + ear, 1 / 12) - 1;
		const out = []; let v = nw; const d = new Date();
		for (let m = 0; m <= months; m++) {
			const dt = new Date(d.getFullYear(), d.getMonth() + m, d.getDate());
			out.push({ month: m, date: dt.toISOString().slice(0, 10), net: Math.round(v) });
			v = v * (1 + r) + monthlyIn;
		}
		return out;
	},

	model(assets, liabilities, sug, fc, busy, error) {
		const totA = AssetStore.totalAssets(), totL = AssetStore.totalLiabilities(), nw = totA - totL;
		const s = sug && sug.suggestions ? sug : null;
		const months = this.months();
		const investPP = s ? s.suggestions.investmentPerPerson : AssetStore.suggestInvestmentPerPerson();
		const jointPP = s ? s.suggestions.jointSpendPerPerson : AssetStore.suggestJointSpendPerPerson();
		const ear = s ? s.expectedAnnualReturn : 0.05;

		let series = fc && Array.isArray(fc.series) ? fc.series : [];
		let forecastSource = "hf";
		if (!series.length) {
			forecastSource = "local";
			series = this.localSeries(nw, investPP * 2, ear, months);
		}
		const end = series.length ? series[series.length - 1].net : nw;

		return {
			assets: assets || [], liabilities: liabilities || [],
			totals: { assets: totA, liabilities: totL, netWorth: nw },
			riskOptions: this.riskOptions, risk: this.risk(), months, income: this.income(),
			suggest: {
				source: s ? "hf" : "local",
				riskTier: s ? s.riskTier : null, ear: s ? s.expectedAnnualReturn : null,
				split: s ? s.portfolioSplit : null, investableRatio: s ? s.investableRatio : null,
				investPerPerson: investPP, investCouple: investPP * 2,
				jointPerPerson: jointPP, jointCouple: jointPP * 2
			},
			series, forecastSource, endValue: end, growth: end - nw,
			busy: !!busy, error: error || ""
		};
	}
}
