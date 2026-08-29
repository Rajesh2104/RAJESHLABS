    function refreshAllViews() {
      if (!currentSymbol) return;
      if (apiCache[currentSymbol]?.profile) renderDashboardStats(currentSymbol);
      if (currentAppView === "statements") { 
        renderStatements(); 
        if (currentStatementType === "margins") { if (typeof renderSankeyChart === 'function') renderSankeyChart(); } 
        else { if (typeof renderGraphView === 'function') renderGraphView(); }
      }
      if (currentAppView === "valuation") renderValuation();
      if (currentAppView === "options" && typeof window.loadOptionsView === "function") window.loadOptionsView();
    }

    $$(".nav-btn").forEach(btn => btn.addEventListener("click", () => {
      if (btn.classList.contains("locked")) return setStatus("Search a ticker first.", "error");
      
      if (typeof Tone !== 'undefined') {
        Tone.start().then(() => {
          if (!window.uiSynth) {
            window.uiSynth = new Tone.PolySynth(Tone.Synth, {
              oscillator: { type: "triangle" },
              envelope: { attack: 0.005, decay: 0.1, sustain: 0, release: 0.01 }
            }).toDestination();
            window.uiSynth.volume.value = -15; 
          }
          window.uiSynth.triggerAttackRelease(["G5", "C6"], "64n");
        }).catch(e => console.warn("Tone.js blocked by browser:", e));
      }

      currentAppView = btn.getAttribute("data-view");
      $$(".view-section").forEach(s => {
          s.classList.remove("active");
          s.style.display = "none";
      });
      const activeSec = $(`view-${currentAppView}`);
      if(activeSec) {
          activeSec.classList.add("active");
          activeSec.style.display = "flex";
      }
      
      btn.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
      
      syncNav();
      if (currentAppView === "statements") { 
        renderStatements(); 
        if (currentStatementType === "margins") { if (typeof renderSankeyChart === 'function') renderSankeyChart(); } 
        else { if (typeof renderGraphView === 'function') renderGraphView(); }
      }
      if (currentAppView === "projection") renderProjections();
      if (currentAppView === "valuation") renderValuation();
      if (currentAppView === "options" && typeof window.loadOptionsView === "function") window.loadOptionsView();
    }));

    const toggleTheme = () => {
      document.documentElement.classList.toggle("dark");
      localStorage.setItem("theme", document.documentElement.classList.contains("dark") ? "dark" : "light");
      Chart.defaults.color = getTextColor();
      [tdChartInstance, visualsChartInstance, aiAnalysisChartInstance].forEach(chart => {
        if (chart) {
          if (chart.options.scales?.x) { chart.options.scales.x.ticks.color = getTextColor(); chart.options.scales.x.grid.color = getGridColor(); }
          if (chart.options.scales?.y) { chart.options.scales.y.ticks.color = getTextColor(); chart.options.scales.y.grid.color = getGridColor(); }
          chart.update('none');
        }
      });
      if (currentAppView === 'visuals') renderSankeyChart();
    };

    $("themeToggle")?.addEventListener("click", toggleTheme);
    $("themeToggleMobile")?.addEventListener("click", toggleTheme);

    let searchDebounce;
    $("symbolInput")?.addEventListener("input", (e) => {
      clearTimeout(searchDebounce);
      searchDebounce = setTimeout(() => fetchSuggestions(e.target.value), 300);
    });
    $("symbolInput")?.addEventListener("keydown", e => { if (e.key === "Enter") initSymbol(); });

    async function fetchSuggestions(query) {
      const container = $("suggestionsContainer");
      if(!container) return;
      if (!query.trim()) { container.classList.add("hidden"); return; }
      try {
        const res = await proxyFetch('finnhub', `/search?q=${encodeURIComponent(query)}`);
        if (!res.ok) { console.warn("Finnhub search rate limited."); return; }
        
        const data = await res.json();
        let rawItems = Array.isArray(data.result) ? data.result : [];
        let items = rawItems.filter(s => s.symbol && !s.symbol.includes('.') && !s.symbol.includes(':'));
        const q = query.toUpperCase();
        
        items = items.filter(s => {
             const sym = s.symbol.toUpperCase();
             const desc = (s.description || '').toUpperCase();
             return sym.startsWith(q) || desc.startsWith(q) || desc.includes(' ' + q);
        });
        
        items.sort((a, b) => {
            const symA = a.symbol.toUpperCase();
            const symB = b.symbol.toUpperCase();
            if (symA === q && symB !== q) return -1;
            if (symB === q && symA !== q) return 1;
            const aStarts = symA.startsWith(q);
            const bStarts = symB.startsWith(q);
            if (aStarts && !bStarts) return -1;
            if (!aStarts && bStarts) return 1;
            return 0;
        });

        items = items.slice(0, 5);

        if (!items.length) { container.classList.add("hidden"); return; }
        
        container.innerHTML = items.map(s => {
          const sym = s.symbol;
          const name = s.description || ''; 
          return `
          <div class="px-4 py-3 cursor-pointer hover:bg-gray-100 dark:hover:bg-white/10 border-b border-gray-200 dark:border-white/5 last:border-0 flex items-center gap-2 transition-colors text-xs md:text-sm" onclick="selectSuggestion('${sym}')">
            <span class="font-bold text-cyber-red tabular-nums whitespace-nowrap">${sym}</span>
            <span class="text-gray-400 dark:text-gray-600 font-bold">:</span>
            <span class="text-gray-800 dark:text-gray-300 truncate font-medium">${name}</span>
          </div>
        `}).join("");
        
        container.classList.remove("hidden");
      } catch (e) { 
        console.warn("Suggestion fetch failed:", e);
        container.classList.add("hidden"); 
      }
    }
    
    window.selectSuggestion = (sym) => { 
        if($("symbolInput")) $("symbolInput").value = sym; 
        if($("suggestionsContainer")) $("suggestionsContainer").classList.add("hidden"); 
        initSymbol(); 
    };
    
    document.addEventListener("click", e => { 
        const input = $("symbolInput");
        const container = $("suggestionsContainer");
        if (input && container && !input.contains(e.target) && !container.contains(e.target)) {
            container.classList.add("hidden"); 
        }
    });

    async function initSymbol() {
      const input = $("symbolInput");
      if(!input) return;
      const sym = input.value.toUpperCase().trim();
      if (!sym) return;
      
      rawDailyData = [];
      if (tdChartInstance) tdChartInstance.destroy(); tdChartInstance = null;
      if (visualsChartInstance) visualsChartInstance.destroy(); visualsChartInstance = null;
      if (aiAnalysisChartInstance) aiAnalysisChartInstance.destroy(); aiAnalysisChartInstance = null;
      cleanup3DPie("kpiPieContainer");
      cleanup3DPie("geoPieContainer");

      currentSymbol = sym;
      apiCache[sym] = apiCache[sym] || {};
      
      if($("suggestionsContainer")) $("suggestionsContainer").classList.add("hidden");
      $$(".mini-ticker").forEach(el => el.textContent = sym);
      
      if($("dashboardEmptyState")) $("dashboardEmptyState").classList.add("hidden");
      if($("dashboardDataArea")) {
          $("dashboardDataArea").classList.remove("hidden");
          $("dashboardDataArea").classList.add("flex");
      }
      
      setStatus(`Initializing ${sym}...`, "loading");
      syncNav();
      
      await fetchProfile(sym);
      fetchNews(sym);
      loadFinancials(sym);
      fetchDailyCandles(sym);
      fetchSecFilings(sym);
      fetchValuationData(sym);
      
      if (typeof connectStockWebSocket === 'function') {
          connectStockWebSocket(sym);
      }
    }

    async function fetchProfile(sym) {
      try {
        const [pRes, qRes, mRes] = await Promise.all([
          proxyFetch('finnhub', `/stock/profile2?symbol=${sym}`).then(r=>r.json()).catch(()=>({})),
          proxyFetch('finnhub', `/quote?symbol=${sym}`).then(r=>r.json()).catch(()=>({})),
          proxyFetch('finnhub', `/stock/metric?symbol=${sym}&metric=all`).then(r=>r.json()).catch(()=>({}))
        ]);
        
        const m = mRes.metric || {};
        
        const p = {
            name: pRes.name,
            exchange: pRes.exchange,
            logo: pRes.logo,
            marketcap: pRes.marketCapitalization ? pRes.marketCapitalization * 1e6 : null,
            sharesoutstanding: pRes.shareOutstanding ? pRes.shareOutstanding * 1e6 : null,
            industry: pRes.finnhubIndustry,
            pe: m.peExclExtraTTM || m.peBasicExclExtraTTM || m.peNormalizedAnnual || null,
            pb: m.pbAnnual || m.pbQuarterly || null,
            beta: m.beta || null,
            dividendyield: m.dividendYieldIndicatedAnnual || m.dividendYield5Y || null,
            eps: m.epsTTM || m.epsExclExtraItemsTTM || null
        };
        const q = {
            price: qRes.c,
            change: qRes.d,
            changePct: qRes.dp,
            prevClose: qRes.pc
        };
        
        apiCache[sym].profile = { p, q };
        renderDashboardStats(sym);
      } catch (e) { console.error(e); }
    }

    function renderDashboardStats(sym) {
      const { p, q } = apiCache[sym].profile;
      
      if($("companyFullName")) $("companyFullName").textContent = p.name || p.companyName || p.Name || sym;
      if($("exchangeDisplay")) $("exchangeDisplay").textContent = p.exchange || p.exchangeShortName || p.Exchange || "—";
      
      const logoEl = $("companyLogo");
      if (logoEl) {
          if (p.logo) {
              logoEl.src = p.logo;
              logoEl.classList.remove("hidden");
          } else {
              logoEl.classList.add("hidden");
              logoEl.src = "";
          }
      }
      
      const price = parseFloat(q.price || q.c || p.price || q['05. price']);
      if (!isNaN(price)) {
        if($("stockPriceDisplay")) $("stockPriceDisplay").textContent = `$${price.toFixed(2)}`;
        if($("optionsSymbolDisplay")) $("optionsSymbolDisplay").textContent = sym;
        if($("optionsPriceDisplay")) $("optionsPriceDisplay").textContent = `$${price.toFixed(2)}`;
        
        const change = parseFloat(q.change || q.d || q['09. change'] || 0);
        const changePctRaw = q.changePct || q.dp || q['10. change percent'] || "0";
        const changePct = parseFloat(String(changePctRaw).replace('%',''));
        const up = change >= 0;
        
        const changeEl = $("stockChangeDisplay");
        if(changeEl) {
            changeEl.className = `text-base md:text-lg font-bold tabular-nums tracking-tight ${up ? 'text-green-600 dark:text-cyber-green' : 'text-red-600 dark:text-cyber-red'}`;
            changeEl.innerHTML = `${up?'+':''}${change.toFixed(2)} (${up?'+':''}${changePct.toFixed(2)}%)`;
        }

        const optionsChangeEl = $("optionsChangeDisplay");
        if(optionsChangeEl) {
            optionsChangeEl.className = `text-sm md:text-base font-bold tabular-nums tracking-tight ${up ? 'text-green-600 dark:text-cyber-green' : 'text-red-600 dark:text-cyber-red'}`;
            optionsChangeEl.innerHTML = `${up?'+':''}${change.toFixed(2)} (${up?'+':''}${changePct.toFixed(2)}%)`;
        }
      }
      
      const getStat = (obj, keys) => getVal(obj, keys) || undefined;

      let mktCap = getStat(p, ["marketcap", "marketcapitalization"]) || getStat(q, ["marketcap"]);
      if (mktCap > 0 && mktCap < 10000000) mktCap *= 1e6;

      let sharesOut = getStat(p, ["shares", "sharesoutstanding"]);
      if (sharesOut > 0 && sharesOut < 100000) sharesOut *= 1e6;

      const pe = getStat(p, ["pe", "peratio", "priceearnings", "forwardpe", "trailingpe"]) || getStat(q, ["pe"]);
      const eps = getStat(p, ["eps", "dilutedeps", "earningspershare", "ttmeps"]);
      
      let divYield = getStat(p, ["dividendyield", "divyield", "yield"]) || getStat(q, ["dividendyield"]);
      
      const pb = getStat(p, ["pb", "pbratio", "pricetobook"]);
      const beta = getStat(p, ["beta"]);
      
      const grid = $("statGrid");
      if(grid) {
          grid.innerHTML = `
            <div class="bg-white/30 dark:bg-black/30 p-2 md:p-3 rounded-lg border border-gray-200 dark:border-white/10"><div class="text-[9px] md:text-[10px] text-gray-500 uppercase font-bold tracking-widest">Market Cap</div><div class="text-sm md:text-base font-bold tabular-nums text-gray-900 dark:text-gray-200 tracking-tight">${mktCap ? '$'+fmt(mktCap) : '—'}</div></div>
            <div class="bg-white/30 dark:bg-black/30 p-2 md:p-3 rounded-lg border border-gray-200 dark:border-white/10"><div class="text-[9px] md:text-[10px] text-gray-500 uppercase font-bold tracking-widest">Shares Out</div><div class="text-sm md:text-base font-bold tabular-nums text-gray-900 dark:text-gray-200 tracking-tight">${sharesOut ? fmt(sharesOut) : '—'}</div></div>
            <div class="bg-white/30 dark:bg-black/30 p-2 md:p-3 rounded-lg border border-gray-200 dark:border-white/10"><div class="text-[9px] md:text-[10px] text-gray-500 uppercase font-bold tracking-widest">P/E Ratio</div><div class="text-sm md:text-base font-bold tabular-nums text-gray-900 dark:text-gray-200 tracking-tight">${pe ? pe.toFixed(2) : '—'}</div></div>
            <div class="bg-white/30 dark:bg-black/30 p-2 md:p-3 rounded-lg border border-gray-200 dark:border-white/10"><div class="text-[9px] md:text-[10px] text-gray-500 uppercase font-bold tracking-widest">P/B Ratio</div><div class="text-sm md:text-base font-bold tabular-nums text-gray-900 dark:text-gray-200 tracking-tight">${pb ? pb.toFixed(2) : '—'}</div></div>
            <div class="bg-white/30 dark:bg-black/30 p-2 md:p-3 rounded-lg border border-gray-200 dark:border-white/10"><div class="text-[9px] md:text-[10px] text-gray-500 uppercase font-bold tracking-widest">EPS (TTM)</div><div class="text-sm md:text-base font-bold tabular-nums text-gray-900 dark:text-gray-200 tracking-tight">${eps ? '$'+eps.toFixed(2) : '—'}</div></div>
            <div class="bg-white/30 dark:bg-black/30 p-2 md:p-3 rounded-lg border border-gray-200 dark:border-white/10"><div class="text-[9px] md:text-[10px] text-gray-500 uppercase font-bold tracking-widest">Div Yield</div><div class="text-sm md:text-base font-bold tabular-nums text-gray-900 dark:text-gray-200 tracking-tight">${divYield ? divYield.toFixed(2)+'%' : '—'}</div></div>
            <div class="bg-white/30 dark:bg-black/30 p-2 md:p-3 rounded-lg border border-gray-200 dark:border-white/10"><div class="text-[9px] md:text-[10px] text-gray-500 uppercase font-bold tracking-widest">Beta</div><div class="text-sm md:text-base font-bold tabular-nums text-gray-900 dark:text-gray-200 tracking-tight">${beta ? beta.toFixed(2) : '—'}</div></div>
            <div class="bg-white/30 dark:bg-black/30 p-2 md:p-3 rounded-lg border border-gray-200 dark:border-white/10"><div class="text-[9px] md:text-[10px] text-gray-500 uppercase font-bold tracking-widest">Industry</div><div class="text-sm md:text-base font-bold truncate text-gray-900 dark:text-gray-200 tracking-tight" title="${p.industry || p.Industry || '—'}">${p.industry || p.Industry || '—'}</div></div>
          `;
      }
    }

    async function fetchNews(sym) {
      try {
        const toDate = new Date().toISOString().split('T')[0];
        const fromDateObj = new Date();
        fromDateObj.setDate(fromDateObj.getDate() - 30);
        const fromDate = fromDateObj.toISOString().split('T')[0];
        
        const res = await proxyFetch('finnhub', `/company-news?symbol=${sym}&from=${fromDate}&to=${toDate}`).then(r=>r.json());
        const rawItems = Array.isArray(res) ? res : [];
        const items = rawItems.slice(0, 8);
        
        const container = $("newsContainer");
        if(container) {
            container.innerHTML = items.map(n => {
              const d = new Date(n.datetime * 1000).toLocaleDateString(undefined, {month:"short", day:"numeric"});
              return `<a href="${n.url || n.link || '#'}" target="_blank" class="glass-panel hover:bg-gray-100 dark:hover:bg-white/10 p-3 md:p-4 rounded-xl flex flex-col gap-1.5 md:gap-2 transition-colors border border-gray-200 dark:border-white/10">
                <span class="text-[9px] md:text-[10px] text-cyber-blue font-bold uppercase tracking-wide">${n.source || 'News'} &middot; ${d}</span>
                <span class="text-xs md:text-sm font-semibold line-clamp-2 text-gray-800 dark:text-gray-200">${n.headline || 'View Article'}</span>
              </a>`;
            }).join("");
        }
      } catch (e) {}
    }

    async function fetchSecFilings(sym) {
      try {
        const res = await proxyFetch('finnhub', `/stock/filings?symbol=${sym}`);
        const data = await res.json();
        
        if (Array.isArray(data)) {
            apiCache[sym].filings = data;
            if (currentAppView === "projection") renderProjections();
        }
      } catch (e) { console.error("Finnhub SEC Filings fetch failed:", e); }
    }
    
    let stockSocket = null;
    async function connectStockWebSocket(sym) {
        if (stockSocket) {
            stockSocket.close();
            stockSocket = null;
        }

        let alpacaKey = '';
        let alpacaSecret = '';
        try {
            const configRes = await proxyFetch('config', '');
            const config = await configRes.json();
            alpacaKey = config.alpacaKey;
            alpacaSecret = config.alpacaSecret;
        } catch(e) {
            console.error("Failed to load Alpaca keys for websocket", e);
            return;
        }
        
        if (!alpacaKey || !alpacaSecret || alpacaKey.trim() === '' || alpacaSecret.trim() === '') {
            console.error("Alpaca keys missing after config fetch");
            return;
        }
        
        if (!alpacaKey || !alpacaSecret) return;

        stockSocket = new WebSocket('wss://stream.data.alpaca.markets/v2/iex');

        stockSocket.onopen = () => {
            const authMsg = {
                action: 'auth',
                key: alpacaKey,
                secret: alpacaSecret
            };
            stockSocket.send(JSON.stringify(authMsg));
        };

        stockSocket.onmessage = (event) => {
            const data = JSON.parse(event.data);
            data.forEach(msg => {
                if (msg.T === 'success' && msg.msg === 'authenticated') {
                    const subMsg = {
                        action: 'subscribe',
                        quotes: [sym],
                        trades: [sym]
                    };
                    stockSocket.send(JSON.stringify(subMsg));
                } else if (msg.T === 't' || msg.T === 'q') {
                    let newPrice = null;
                    if (msg.T === 't' && msg.p) newPrice = msg.p;
                    else if (msg.T === 'q' && msg.ap) newPrice = (msg.bp + msg.ap) / 2 || msg.bp;

                    if (newPrice !== null && apiCache[sym] && apiCache[sym].profile && apiCache[sym].profile.q) {
                        const oldPrice = apiCache[sym].profile.q.price || newPrice;
                        apiCache[sym].profile.q.price = newPrice;
                        
                        // Update change and changePct if prevClose is available
                        const pc = apiCache[sym].profile.q.prevClose;
                        if (pc) {
                            apiCache[sym].profile.q.change = newPrice - pc;
                            apiCache[sym].profile.q.changePct = ((newPrice - pc) / pc) * 100;
                        }

                        const priceEl = $("stockPriceDisplay");
                        if (priceEl) {
                            priceEl.textContent = `$${newPrice.toFixed(2)}`;
                            
                            const colorClass = newPrice > oldPrice ? 'text-green-500' : (newPrice < oldPrice ? 'text-red-500' : null);
                            if (colorClass) {
                                priceEl.classList.add(colorClass);
                                setTimeout(() => {
                                    priceEl.classList.remove(colorClass);
                                }, 300);
                            }
                        }

                        const optionsPriceEl = $("optionsPriceDisplay");
                        if (optionsPriceEl) {
                            optionsPriceEl.textContent = `$${newPrice.toFixed(2)}`;
                            
                            const colorClass = newPrice > oldPrice ? 'text-green-500' : (newPrice < oldPrice ? 'text-red-500' : null);
                            if (colorClass) {
                                optionsPriceEl.classList.add(colorClass);
                                setTimeout(() => {
                                    optionsPriceEl.classList.remove(colorClass);
                                }, 300);
                            }
                        }
                        
                        const changeEl = $("stockChangeDisplay");
                        if (changeEl && pc) {
                            const change = apiCache[sym].profile.q.change;
                            const changePct = apiCache[sym].profile.q.changePct;
                            const up = change >= 0;
                            changeEl.className = `text-base md:text-lg font-bold tabular-nums tracking-tight ${up ? 'text-green-600 dark:text-cyber-green' : 'text-red-600 dark:text-cyber-red'}`;
                            changeEl.innerHTML = `${up?'+':''}${change.toFixed(2)} (${up?'+':''}${changePct.toFixed(2)}%)`;
                        }

                        const optionsChangeEl = $("optionsChangeDisplay");
                        if (optionsChangeEl && pc) {
                            const change = apiCache[sym].profile.q.change;
                            const changePct = apiCache[sym].profile.q.changePct;
                            const up = change >= 0;
                            optionsChangeEl.className = `text-sm md:text-base font-bold tabular-nums tracking-tight ${up ? 'text-green-600 dark:text-cyber-green' : 'text-red-600 dark:text-cyber-red'}`;
                            optionsChangeEl.innerHTML = `${up?'+':''}${change.toFixed(2)} (${up?'+':''}${changePct.toFixed(2)}%)`;
                        }
                        
                        // Re-render the options highlight if the options view is currently active
                        if (currentAppView === "options" && typeof window.updateOptionsClosestStrike === "function") {
                            window.updateOptionsClosestStrike(newPrice);
                        }
                    }
                }
            });
        };

        stockSocket.onerror = (e) => console.error("Alpaca Stock WebSocket Error:", e);
    }
