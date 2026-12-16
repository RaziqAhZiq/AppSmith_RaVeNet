export default {
	status: "",
	loading: false,

	monthsSinceStart() {
		const s = new Date(Config.startDate), n = new Date();
		return Math.max(0, (n.getFullYear() - s.getFullYear()) * 12 + (n.getMonth() - s.getMonth()));
	},

	// ---------- Flex XML helpers (regex based, no parser dependency) ----------
	tag(xml, name) {
		const m = String(xml).match(new RegExp("<" + name + ">([\\s\\S]*?)</" + name + ">"));
		return m ? m[1].trim() : null;
	},
	attrs(tagStr) {
		const o = {}; const re = /([A-Za-z0-9_]+)="([^"]*)"/g; let m;
		while ((m = re.exec(tagStr))) o[m[1]] = m[2].replace(/&amp;/g, "&");
		return o;
	},
	elements(xml, name) {
		const re = new RegExp("<" + name + "\\s[^>]*?/?>", "g");
		return (String(xml).match(re) || []).map(t => this.attrs(t));
	},
	num(v) { const n = Number(v); return isFinite(n) ? n : 0; },

	parseStatement(xml) {
		let pos = this.elements(xml, "OpenPosition");
		if (pos.some(p => p.levelOfDetail)) pos = pos.filter(p => p.levelOfDetail === "SUMMARY");
		const positions = pos.map(p => ({
			symbol: p.symbol, description: p.description, currency: p.currency,
			fx: this.num(p.fxRateToBase || 1), qty: this.num(p.position), price: this.num(p.markPrice),
			value: this.num(p.positionValue), cost: this.num(p.costBasisMoney), pnl: this.num(p.fifoPnlUnrealized)
		}));
		const eq = this.elements(xml, "EquitySummaryByReportDateInBase");
		const last = eq[eq.length - 1];
		const navRows = this.elements(xml, "ChangeInNAV");
		const nav = last ? this.num(last.total)
			: navRows[0] ? this.num(navRows[0].endingValue)
			: positions.reduce((a, p) => a + p.value * p.fx, 0);
		const st = this.elements(xml, "FlexStatement")[0] || {};
		return { reportDate: (last && last.reportDate) || st.toDate || "", nav, positions, live: true, fetchedAt: new Date().toISOString() };
	},

	sleep(ms) { return new Promise(r => setTimeout(r, ms)); },
	asText(r) { return typeof r === "string" ? r : JSON.stringify(r); },

	// ---------- Live pull from IBKR Flex Web Service ----------
	async refresh() {
		if (!Config.flexQueryId) {
			this.status = "Add your Flex Query ID in Config to go live. Showing the 16 Dec 2026 snapshot.";
			showAlert(this.status, "info");
			return;
		}
		this.loading = true;
		try {
			this.status = "Asking IBKR for a fresh statement...";
			const x1 = this.asText(await Flex_SendRequest.run({ q: Config.flexQueryId }));
			if (this.tag(x1, "Status") !== "Success") throw new Error(this.tag(x1, "ErrorMessage") || "SendRequest failed");
			const ref = this.tag(x1, "ReferenceCode");
			for (let i = 0; i < 10; i++) {
				await this.sleep(i === 0 ? 2000 : 4000);
				const x2 = this.asText(await Flex_GetStatement.run({ q: ref }));
				if (x2.includes("<FlexQueryResponse")) {
					const data = this.parseStatement(x2);
					await storeValue("ibkr", data, true);
					this.status = "Live from IBKR, updated " + new Date().toLocaleString("en-SG");
					showAlert("Portfolio refreshed 💖", "success");
					return data;
				}
				const code = this.tag(x2, "ErrorCode");
				if (code && code !== "1019") throw new Error(this.tag(x2, "ErrorMessage") || "Flex error " + code);
			}
			throw new Error("IBKR is still generating the statement. Try again in a minute.");
		} catch (e) {
			this.status = "Refresh failed: " + e.message;
			showAlert(this.status, "error");
		} finally {
			this.loading = false;
		}
	},

	// ---------- Everything the UI needs ----------
	model(stored, status, loading) {
		const d = stored && stored.positions ? stored : Config.snapshot;
		const months = this.monthsSinceStart();

		const contributions = Config.contributions.map(c => ({
			...c, combined: c.veron + c.raziq, total: (c.veron + c.raziq) * months,
			veronTotal: c.veron * months, raziqTotal: c.raziq * months
		}));
		const ibkrContributed = (contributions.find(c => c.key === "ibkr") || {}).total || 0;
		const jointSavings = (contributions.find(c => c.key === "savings") || {}).total || 0;

		const themeOf = {};
		Object.entries(Config.themes).forEach(([t, list]) => list.forEach(s => themeOf[s] = t));

		const positions = d.positions.map(p => ({
			...p, theme: themeOf[p.symbol] || "Other",
			valueBase: p.value * p.fx, pnlBase: p.pnl * p.fx, costBase: p.cost * p.fx,
			pnlPct: p.cost ? (p.pnl / p.cost) * 100 : 0
		})).sort((a, b) => b.valueBase - a.valueBase);

		const posTotal = positions.reduce((a, p) => a + p.valueBase, 0);
		const pnlTotal = positions.reduce((a, p) => a + p.pnlBase, 0);
		const costTotal = positions.reduce((a, p) => a + p.costBase, 0);
		positions.forEach(p => p.weight = d.nav ? (p.valueBase / d.nav) * 100 : 0);

		const themes = Object.keys(Config.themes).concat(["Other"]).map(t => {
			const ps = positions.filter(p => p.theme === t);
			return { name: t, value: ps.reduce((a, p) => a + p.valueBase, 0), symbols: ps.map(p => p.symbol) };
		}).filter(t => t.value > 0).sort((a, b) => b.value - a.value);

		const personal = Object.entries(Config.personal).map(([who, v]) => {
			const pots = v.pots.map(p => ({ ...p, total: p.capital + p.monthly * p.months }));
			return { who, asOf: v.asOf, pots, total: pots.reduce((a, p) => a + p.total, 0) };
		});

		const goals = Config.goals.map(g => ({ ...g, pct: g.target ? Math.min(100, (g.saved / g.target) * 100) : null }));

		const rd = String(d.reportDate || "");
		const reportDate = rd.length === 8 ? rd.slice(0, 4) + "-" + rd.slice(4, 6) + "-" + rd.slice(6, 8) : rd;

		return {
			ccy: Config.baseCcy, live: !!d.live, reportDate, fetchedAt: d.fetchedAt || null,
			status: status || (d.live ? "Live from IBKR" : "Snapshot from your sheet (16 Dec 2026)"),
			loading: !!loading, hasQueryId: !!Config.flexQueryId,
			months, startDate: Config.startDate,
			nav: d.nav, cash: d.nav - posTotal, posTotal, pnlTotal, costTotal,
			pnlPct: costTotal ? (pnlTotal / costTotal) * 100 : 0,
			ibkrContributed, jointSavings,
			growth: d.nav - ibkrContributed,
			growthPct: ibkrContributed ? ((d.nav - ibkrContributed) / ibkrContributed) * 100 : 0,
			nestEgg: d.nav + jointSavings,
			contributions, positions, themes, personal, goals
		};
	}
}
