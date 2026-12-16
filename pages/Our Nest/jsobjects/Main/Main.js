export default {
	status: "",
	loading: false,
	goalsData: null,
	goalsStatus: "",
	goalsBusy: false,

	// ---------- Shared goals (App Goals tab, via the Apps Script API) ----------
	// base64url: only letters, digits, - and _, so it survives the URL untouched
	b64url(s) {
		return btoa(unescape(encodeURIComponent(s))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
	},

	async goalsCall(params) {
		this.goalsBusy = true;
		try {
			const r = await Goals_Call.run(params);
			const d = typeof r === "string" ? JSON.parse(r) : r;
			if (!d || !d.ok) throw new Error((d && d.error) || "no response");
			this.goalsData = d.goals;
			this.goalsStatus = "";
			return d.goals;
		} catch (e) {
			// never show the request URL: it carries the key
			const msg = String(e.message || e).replace(/https?:\S+/g, "").replace(/key=[^&\s"]+/g, "").slice(0, 120);
			this.goalsStatus = "Couldn't reach the goals sheet" + (msg.trim() ? " (" + msg.trim() + ")" : "");
			return null;
		} finally {
			this.goalsBusy = false;
		}
	},

	// Every click in the dashboard lands here
	async handle(a) {
		if (!a || !a.type) return;
		const p = a.payload || {};
		if (a.type === "ready" || a.type === "reloadGoals") return this.goalsCall({ action: "list" });
		if (a.type === "saveGoal") {
			const ok = await this.goalsCall({ action: "save", g: this.b64url(JSON.stringify(p.goal)) });
			showAlert(ok ? "Goal saved 💖" : this.goalsStatus, ok ? "success" : "error");
			return;
		}
		if (a.type === "deleteGoal") {
			const ok = await this.goalsCall({ action: "delete", id: p.id });
			showAlert(ok ? "Goal removed" : this.goalsStatus, ok ? "info" : "error");
			return;
		}
		if (a.type === "refresh") return this.refresh();
	},

	goalIcon(g) {
		const t = String((g.goal || "") + " " + (g.group || ""));
		if (/wedding|ring/i.test(t)) return "💍";
		if (/reno|furnit/i.test(t)) return "🛋️";
		if (/stamp|duty|legal/i.test(t)) return "📜";
		if (/hdb|flat|house|home|condo/i.test(t)) return "🏡";
		if (/travel|trip|holiday|honeymoon/i.test(t)) return "✈️";
		if (/car/i.test(t)) return "🚗";
		if (/emergency|rainy/i.test(t)) return "☂️";
		return "🎯";
	},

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
	model(stored, status, loading, goalsData, goalsStatus, goalsBusy) {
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

		const n = x => { const v = Number(String(x ?? "").replace(/[^0-9.-]/g, "")); return isFinite(v) ? v : 0; };
		const live = Array.isArray(goalsData);
		const src = live ? goalsData : Config.goals.map((g, i) => ({
			id: "cfg-" + i, group: g.group, goal: g.name, target: g.target ?? "", saved: g.saved,
			veron: g.split ? g.split.Veron : "", raziq: g.split ? g.split.Raziq : "", source: g.source || ""
		}));
		const goals = src.map(g => {
			const target = n(g.target), saved = n(g.saved);
			return {
				id: String(g.id), group: g.group || "Other", goal: g.goal || "Goal", source: g.source || "",
				target: target || null, saved, veron: n(g.veron) || null, raziq: n(g.raziq) || null,
				emoji: this.goalIcon(g), pct: target ? Math.min(100, (saved / target) * 100) : null
			};
		});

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
			contributions, positions, themes, personal, goals,
			goalsLive: live, goalsStatus: goalsStatus || "", goalsBusy: !!goalsBusy
		};
	}
}
