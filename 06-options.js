let currentOptionsData = {
    contracts: [],
    snapshots: {},
    expirations: [],
    groupedByExpiry: {}
};

let optionsSocket = null;

function updateCellFlash(el, value) {
    if (!el || value === undefined || value === null) return;
    const oldVal = parseFloat(el.innerText);
    const newVal = Number(value).toFixed(2);
    if (el.innerText !== newVal) {
        el.innerText = newVal;
        el.classList.remove('flash-up', 'flash-down');
        void el.offsetWidth; // trigger reflow
        if (!isNaN(oldVal)) {
            if (newVal > oldVal) el.classList.add('flash-up');
            else if (newVal < oldVal) el.classList.add('flash-down');
        } else {
            el.classList.add('flash-up'); // default flash if previous was '-'
        }
    }
}

async function fetchAlpacaOptionsContracts(symbol) {
    const todayStr = new Date().toISOString().split('T')[0];
    const endpoint = `/v2/options/contracts?underlying_symbols=${symbol}&status=active&limit=10000&expiration_date_gte=${todayStr}`;
    
    try {
        const response = await proxyFetch('alpaca-paper', endpoint, {
            headers: {
                "Accept": "application/json"
            }
        });
        if (!response.ok) throw new Error(`Alpaca Contracts API error: ${response.status}`);
        const data = await response.json();
        return data.option_contracts || [];
    } catch (e) {
        console.error("Error fetching Alpaca Options Contracts:", e);
        return [];
    }
}

async function fetchAlpacaOptionsSnapshots(symbol) {
    const endpoint = `/v1beta1/options/snapshots/${symbol}?feed=indicative&limit=1000`;
    
    try {
        const response = await proxyFetch('alpaca', endpoint, {
            headers: {
                "Accept": "application/json"
            }
        });
        if (!response.ok) throw new Error(`Alpaca Snapshots API error: ${response.status}`);
        const data = await response.json();
        return data.snapshots || {};
    } catch (e) {
        console.error("Error fetching Alpaca Options Snapshots:", e);
        return {};
    }
}

async function loadOptionsData(symbol) {
    if (!symbol) return;
    
    const emptyState = $("optionsEmptyState");
    const loadingState = $("optionsLoadingState");
    const dataArea = $("optionsDataArea");
    
    if (emptyState) emptyState.classList.add("hidden");
    if (loadingState) loadingState.classList.remove("hidden");
    if (dataArea) dataArea.classList.add("hidden");
    
    setStatus(`Fetching options data for ${symbol}...`, "loading");

    const [contracts, snapshots] = await Promise.all([
        fetchAlpacaOptionsContracts(symbol),
        fetchAlpacaOptionsSnapshots(symbol)
    ]);
    
    if (contracts.length === 0) {
        setStatus(`No active options found for ${symbol}`, "error");
        if (loadingState) loadingState.classList.add("hidden");
        if (emptyState) {
            emptyState.classList.remove("hidden");
            emptyState.querySelector("h3").innerText = `No Options Found for ${symbol}`;
            emptyState.querySelector("p").innerText = "This symbol may not have tradable options on Alpaca.";
        }
        return;
    }
    
    currentOptionsData.contracts = contracts;
    currentOptionsData.snapshots = snapshots;
    
    // Process and group by expiration
    const expirationsSet = new Set();
    const grouped = {};
    
    contracts.forEach(contract => {
        const exp = contract.expiration_date;
        expirationsSet.add(exp);
        if (!grouped[exp]) {
            grouped[exp] = { calls: {}, puts: {} };
        }
        
        const strike = parseFloat(contract.strike_price);
        const type = contract.type; // 'call' or 'put'
        
        // Match snapshot data if available
        const snapshot = snapshots[contract.symbol] || null;
        
        const dataPoint = {
            contract,
            snapshot,
            strike
        };
        
        if (type === 'call') {
            grouped[exp].calls[strike] = dataPoint;
        } else {
            grouped[exp].puts[strike] = dataPoint;
        }
    });
    
    // Sort expirations
    currentOptionsData.expirations = Array.from(expirationsSet).sort((a, b) => new Date(a) - new Date(b));
    currentOptionsData.groupedByExpiry = grouped;
    
    // Populate select
    const select = $("optionsExpirationSelect");
    select.innerHTML = "";
    currentOptionsData.expirations.forEach(exp => {
        const option = document.createElement("option");
        option.value = exp;
        
        const [year, month, day] = exp.split('-');
        const expDateLocal = new Date(year, month - 1, day);
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        const diffTime = expDateLocal - today;
        const diffDays = Math.max(0, Math.ceil(diffTime / (1000 * 60 * 60 * 24)));
        const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
        const dateStr = `${day} ${months[parseInt(month, 10) - 1]} ${year}`;
        
        option.innerText = `${dateStr} (${diffDays} Days)`;
        select.appendChild(option);
    });
    
    select.onchange = (e) => {
        renderOptionsChain(e.target.value);
    };

    const strikeCountSelect = document.getElementById("optionsStrikeCountSelect");
    if (strikeCountSelect) {
        strikeCountSelect.onchange = () => {
            if (select.value) {
                renderOptionsChain(select.value);
            }
        };
    }
    
    // Initial render for the nearest expiration
    if (currentOptionsData.expirations.length > 0) {
        renderOptionsChain(currentOptionsData.expirations[0]);
        if (loadingState) loadingState.classList.add("hidden");
        if (dataArea) dataArea.classList.remove("hidden");
        setStatus(`Options loaded for ${symbol}`, "success");
    } else {
        if (loadingState) loadingState.classList.add("hidden");
        if (emptyState) emptyState.classList.remove("hidden");
    }
}

function renderOptionsChain(expirationDate) {
    const tbody = $("optionsTableBody");
    tbody.innerHTML = "";
    
    const dataForExp = currentOptionsData.groupedByExpiry[expirationDate];
    if (!dataForExp) return;
    
    const currentPrice = apiCache?.[currentSymbol]?.profile?.q?.price || 0;
    
    // Get all unique strikes for this expiration and sort them
    const allStrikes = new Set([...Object.keys(dataForExp.calls), ...Object.keys(dataForExp.puts)]);
    const sortedStrikes = Array.from(allStrikes).map(Number).sort((a, b) => a - b);
    
    let closestStrike = null;
    let closestIdx = -1;
    if (currentPrice > 0 && sortedStrikes.length > 0) {
        closestStrike = sortedStrikes.reduce((prev, curr) => Math.abs(curr - currentPrice) < Math.abs(prev - currentPrice) ? curr : prev);
        closestIdx = sortedStrikes.indexOf(closestStrike);
    }

    let filteredStrikes = sortedStrikes;
    const strikeCountSelect = document.getElementById("optionsStrikeCountSelect");
    if (strikeCountSelect && strikeCountSelect.value !== "all" && closestIdx !== -1) {
        const count = parseInt(strikeCountSelect.value, 10);
        const half = Math.floor(count / 2);
        let startIdx = Math.max(0, closestIdx - half);
        let endIdx = Math.min(sortedStrikes.length - 1, startIdx + count - 1);
        
        if (endIdx - startIdx + 1 < count) {
            startIdx = Math.max(0, endIdx - count + 1);
        }
        filteredStrikes = sortedStrikes.slice(startIdx, endIdx + 1);
    }
    
    const fmtOpt = (val, dec = 2) => {
        if (val === undefined || val === null) return "-";
        return Number(val).toFixed(dec);
    };
    
    const renderRow = (strike) => {
        const callData = dataForExp.calls[strike];
        const putData = dataForExp.puts[strike];
        
        const callSnap = callData?.snapshot;
        const putSnap = putData?.snapshot;
        
        // Extract metrics or default to empty (handling both camelCase and snake_case for Alpaca v1beta1)
        const cBid = callSnap?.latestQuote?.bp ?? callSnap?.latest_quote?.bp;
        const cAsk = callSnap?.latestQuote?.ap ?? callSnap?.latest_quote?.ap;
        const cLtp = callSnap?.latestTrade?.p ?? callSnap?.latest_trade?.p;
        const cVol = callSnap?.dailyBar?.v ?? callSnap?.daily_bar?.v;
        const cOi = callData?.contract?.open_interest;
        const cIv = callSnap?.impliedVolatility ?? callSnap?.implied_volatility;
        
        const pBid = putSnap?.latestQuote?.bp ?? putSnap?.latest_quote?.bp;
        const pAsk = putSnap?.latestQuote?.ap ?? putSnap?.latest_quote?.ap;
        const pLtp = putSnap?.latestTrade?.p ?? putSnap?.latest_trade?.p;
        const pVol = putSnap?.dailyBar?.v ?? putSnap?.daily_bar?.v;
        const pOi = putData?.contract?.open_interest;
        const pIv = putSnap?.impliedVolatility ?? putSnap?.implied_volatility;
        
        const isClosest = strike === closestStrike;
        const cSym = callData?.contract?.symbol || `C-${strike}`;
        const pSym = putData?.contract?.symbol || `P-${strike}`;
        
        const tr = document.createElement("tr");
        tr.id = `opt-row-${strike}`;
        tr.className = `border-b ${isClosest ? 'bg-blue-50/50 dark:bg-blue-900/10 border-blue-200 dark:border-blue-800' : 'border-gray-100 dark:border-white/5 hover:bg-gray-50 dark:hover:bg-white/5'} transition-colors`;
        
        tr.innerHTML = `
            <td id="opt-${cSym}-cvol" class="py-2 px-2 text-right text-gray-500 transition-colors">${fmtOpt(cVol, 0)}</td>
            <td id="opt-${cSym}-coi" class="py-2 px-2 text-right text-gray-500">${fmtOpt(cOi, 0)}</td>
            <td id="opt-${cSym}-civ" class="py-2 px-2 text-right text-cyber-blue transition-colors">${cIv ? (cIv * 100).toFixed(2) + '%' : '-'}</td>
            <td id="opt-${cSym}-cltp" class="py-2 px-2 text-right font-bold text-gray-800 dark:text-gray-200 transition-colors">${fmtOpt(cLtp)}</td>
            <td id="opt-${cSym}-cbid" class="py-2 px-2 text-right text-green-600 dark:text-green-400 font-medium transition-colors">${fmtOpt(cBid)}</td>
            <td id="opt-${cSym}-cask" class="py-2 px-2 text-right text-green-600 dark:text-green-400 font-medium transition-colors">${fmtOpt(cAsk)}</td>
            
            <td id="opt-strike-${strike}" class="py-2 px-4 text-center font-black ${isClosest ? 'text-blue-900 dark:text-blue-100 bg-blue-200 dark:bg-blue-800/60 border-l border-r border-blue-300 dark:border-blue-700/80 shadow-md ring-2 ring-blue-400/50 relative z-10' : 'text-blue-800 dark:text-blue-200 bg-blue-50 dark:bg-blue-900/30 border-l border-r border-blue-100 dark:border-blue-800/50 shadow-inner'}">${strike.toFixed(2)}</td>
            
            <td id="opt-${pSym}-pbid" class="py-2 px-2 text-left text-red-600 dark:text-red-400 font-medium transition-colors">${fmtOpt(pBid)}</td>
            <td id="opt-${pSym}-pask" class="py-2 px-2 text-left text-red-600 dark:text-red-400 font-medium transition-colors">${fmtOpt(pAsk)}</td>
            <td id="opt-${pSym}-pltp" class="py-2 px-2 text-left font-bold text-gray-800 dark:text-gray-200 transition-colors">${fmtOpt(pLtp)}</td>
            <td id="opt-${pSym}-piv" class="py-2 px-2 text-left text-cyber-blue transition-colors">${pIv ? (pIv * 100).toFixed(2) + '%' : '-'}</td>
            <td id="opt-${pSym}-poi" class="py-2 px-2 text-left text-gray-500">${fmtOpt(pOi, 0)}</td>
            <td id="opt-${pSym}-pvol" class="py-2 px-2 text-left text-gray-500 transition-colors">${fmtOpt(pVol, 0)}</td>
        `;
        
        // ── Strategy Builder: click row to add a leg
        tr.style.cursor = 'pointer';
        tr.title = `Click to add ${strike.toFixed(2)} to Strategy Builder`;
        tr.addEventListener('click', () => {
            const select = document.getElementById('optionsExpirationSelect');
            const expiry = select?.options?.[select.selectedIndex]?.text?.split(' (')[0] || select?.value || '';
            if (typeof SB !== 'undefined') {
                SB.onRowClick({
                    strike,
                    callPrem : (cBid != null && cAsk != null) ? (cBid + cAsk) / 2 : cLtp,
                    putPrem  : (pBid != null && pAsk != null) ? (pBid + pAsk) / 2 : pLtp,
                    callIV   : cIv,
                    putIV    : pIv,
                    callOI   : cOi,
                    putOI    : pOi,
                    expiry,
                });
            }
        });

        tbody.appendChild(tr);
    };
    
    const activeOptionSymbols = [];
    
    filteredStrikes.forEach(strike => {
        renderRow(strike);
        
        // Collect symbols for websocket subscription
        const callData = dataForExp.calls[strike];
        const putData = dataForExp.puts[strike];
        if (callData?.contract?.symbol) activeOptionSymbols.push(callData.contract.symbol);
        if (putData?.contract?.symbol) activeOptionSymbols.push(putData.contract.symbol);
    });
    
    // Connect WebSocket and subscribe to visible symbols
    connectOptionsWebSocket(activeOptionSymbols);
}

async function connectOptionsWebSocket(symbols) {
    if (optionsSocket) {
        optionsSocket.close();
    }
    if (!symbols || symbols.length === 0) return;
    
    let alpacaKey = '';
    let alpacaSecret = '';
    try {
        const configRes = await proxyFetch('config', '');
        const config = await configRes.json();
        alpacaKey = config.alpacaKey;
        alpacaSecret = config.alpacaSecret;
    } catch(e) {
        console.error("Failed to load Alpaca keys for options websocket", e);
        return;
    }
    
    optionsSocket = new WebSocket('wss://stream.data.alpaca.markets/v1beta1/indicative');
    optionsSocket.binaryType = 'arraybuffer';
    
    optionsSocket.onopen = () => {
        const authMsg = {
            action: 'auth',
            key: alpacaKey,
            secret: alpacaSecret
        };
        optionsSocket.send(MessagePack.encode(authMsg));
    };
    
    optionsSocket.onmessage = (event) => {
        let decoded;
        try {
            decoded = MessagePack.decode(event.data);
        } catch(e) {
            console.error("Alpaca MsgPack decode error:", e);
            return;
        }
        
        if (Array.isArray(decoded)) {
            decoded.forEach(msg => {
                if (msg.T === 'success' && msg.msg === 'authenticated') {
                    // Subscribe to the symbols on screen
                    const subMsg = {
                        action: 'subscribe',
                        quotes: symbols,
                        trades: symbols
                    };
                    optionsSocket.send(MessagePack.encode(subMsg));
                } else if (msg.T === 'q') {
                    // Quote update
                    const sym = msg.S;
                    const bp = msg.bp;
                    const ap = msg.ap;
                    
                    const cbidEl = document.getElementById(`opt-${sym}-cbid`);
                    if (cbidEl) {
                        updateCellFlash(cbidEl, bp);
                        updateCellFlash(document.getElementById(`opt-${sym}-cask`), ap);
                    }
                    
                    const pbidEl = document.getElementById(`opt-${sym}-pbid`);
                    if (pbidEl) {
                        updateCellFlash(pbidEl, bp);
                        updateCellFlash(document.getElementById(`opt-${sym}-pask`), ap);
                    }
                } else if (msg.T === 't') {
                    // Trade update
                    const sym = msg.S;
                    const p = msg.p;
                    
                    const cltpEl = document.getElementById(`opt-${sym}-cltp`);
                    if (cltpEl) {
                        updateCellFlash(cltpEl, p);
                    }
                    
                    const pltpEl = document.getElementById(`opt-${sym}-pltp`);
                    if (pltpEl) {
                        updateCellFlash(pltpEl, p);
                    }
                }
            });
        }
    };
    
    optionsSocket.onerror = (err) => {
        console.error("Alpaca Options WebSocket Error:", err);
    };
}


// Subscribe to app view changes to trigger loading if options view is opened
document.addEventListener("DOMContentLoaded", () => {
    const origSwitchAppView = window.switchAppView || function(){};
    // Re-assign globally or hook into the existing click listeners
    // Actually, it's better to hook into the UI buttons
    const optionsBtn = $("btnViewOptions");
    if (optionsBtn) {
        optionsBtn.addEventListener("click", () => {
            if (currentSymbol) {
                // Check if we need to load or if it's already loaded for this symbol
                if (!currentOptionsData.contracts.length || currentOptionsData.contracts[0]?.underlying_symbol !== currentSymbol) {
                    loadOptionsData(currentSymbol);
                }
            }
        });
    }
});

// Expose a global hook for 02-navigation-events.js or other files to trigger Options load
window.loadOptionsView = () => {
    if (currentSymbol) {
        if (!currentOptionsData.contracts.length || currentOptionsData.contracts[0]?.underlying_symbol !== currentSymbol) {
            loadOptionsData(currentSymbol);
        }
    }
};
