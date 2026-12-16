export default {
	busy: false,

	amount() { return Number(appsmith.store.splitAmount ?? 0); },

	async handle(a) {
		if (!a || !a.type) return;
		if (a.type === "amount") {
			await storeValue("splitAmount", Math.max(0, Number(a.payload.value) || 0));
		}
		if (a.type === "refresh" || (a.type === "ready" && !appsmith.store.prices)) {
			this.busy = true;
			try {
				await StockJS.refresh();
				await storeValue("splitPricesAt", new Date().toISOString());
				if (a.type === "refresh") showAlert("Prices updated 💖", "success");
			} catch (e) {
				showAlert("Couldn't refresh prices: " + e.message, "error");
			} finally {
				this.busy = false;
			}
		}
	},

	model(prices, amount, pricesAt, busy) {
		const amt = this.amount();
		const rows = StockJS.rows(amt).map(r => ({ ...r, ok: r.price > 0 && r.shares > 0 }));
		// Only count a trade (and its fee) when shares are actually bought
		const spend = rows.reduce((s, r) => s + (r.ok ? r.total : 0), 0);
		const fees = rows.reduce((s, r) => s + (r.ok ? r.fee : 0), 0);
		return {
			amount: amt,
			tickers: StockJS.tickers,
			fee: 0.56,
			perBucket: StockJS.tickers.length ? amt / StockJS.tickers.length : 0,
			rows,
			spend, fees, leftover: amt - spend,
			trades: rows.filter(r => r.ok).length,
			noPrice: rows.filter(r => !(r.price > 0)).map(r => r.ticker),
			tooSmall: rows.filter(r => r.price > 0 && !r.ok).map(r => r.ticker),
			pricesAt: pricesAt || null,
			hasPrices: !!prices && Object.values(prices).some(v => Number(v) > 0),
			busy: !!busy
		};
	}
}
