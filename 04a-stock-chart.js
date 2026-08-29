    async function fetchDailyCandles(sym) {
      if($("tdStatus")) {
          $("tdStatus").textContent = "Loading chart...";
          $("tdStatus").classList.remove("hidden");
      }
      try {
        const alpacaKey = localStorage.getItem("ra_alpaca_key") || DEFAULT_ALPACA_KEY;
        const alpacaSecret = localStorage.getItem("ra_alpaca_secret") || DEFAULT_ALPACA_SECRET;
        
        let bars = [];

        if (alpacaKey && alpacaSecret) {
            try {
                const d = new Date();
                d.setFullYear(d.getFullYear() - 15); 
                const start = d.toISOString();
                
                const endpoint = `/v2/stocks/bars?symbols=${sym}&timeframe=1Day&start=${start}&limit=10000&adjustment=all`;
                const r = await proxyFetch('alpaca', endpoint);
                
                if (r.ok) {
                    const d_json = await r.json();
                    const ts = d_json.bars ? d_json.bars[sym] : [];
                    if (ts && ts.length) {
                        bars = ts.map(b => ({
                           datetime: b.t.split('T')[0], 
                           open: parseFloat(b.o), 
                           high: parseFloat(b.h), 
                           low: parseFloat(b.l), 
                           close: parseFloat(b.c)
                        }));
                    }
                } else {
                    console.warn("Alpaca fetch returned non-ok status:", r.status);
                }
            } catch (err) {
                console.warn("Alpaca fetch failed, falling back to secondary provider...", err);
            }
        }

        if (!bars.length) {
            try {
                const toDate = Math.floor(Date.now() / 1000);
                const fromDate = toDate - (15 * 365 * 24 * 60 * 60); // 15 years back
                const endpoint = `/stock/candle?symbol=${sym}&resolution=D&from=${fromDate}&to=${toDate}&adjusted=true`;
                
                const r = await proxyFetch('finnhub', endpoint);
                if (r.ok) {
                    const d = await r.json();
                    if (d.s === "ok" && d.t && d.t.length > 0) {
                        bars = d.t.map((time, index) => ({
                            datetime: new Date(time * 1000).toISOString().split('T')[0],
                            open: parseFloat(d.o[index]),
                            high: parseFloat(d.h[index]),
                            low: parseFloat(d.l[index]),
                            close: parseFloat(d.c[index])
                        }));
                    }
                }
            } catch (err) {
                console.warn("Finnhub fallback failed:", err);
            }
        }
        
        if (!bars.length) throw new Error("No chart data available.");

        bars = bars.filter(b => !isNaN(b.close)).sort((a,b) => new Date(a.datetime) - new Date(b.datetime));
        rawDailyData = bars;
        
        if($("tdStatus")) $("tdStatus").classList.add("hidden");
        applyTimeframe(currentTdRange);
        
        refreshAllViews();
      } catch (e) { 
          if($("tdStatus")) {
              $("tdStatus").textContent = "Chart data temporarily unavailable.";
              $("tdStatus").classList.remove("hidden");
          }
      }
    }

    function applyTimeframe(range) {
      if (!rawDailyData.length) return;
      let filtered = rawDailyData;
      
      if (range !== "MAX") {
          const latestDate = new Date(rawDailyData[rawDailyData.length - 1].datetime);
          const startDate = new Date(latestDate);
          
          if (range === "1D") startDate.setDate(latestDate.getDate() - 1);
          else if (range === "1W") startDate.setDate(latestDate.getDate() - 7);
          else if (range === "1M") startDate.setMonth(latestDate.getMonth() - 1);
          else if (range === "1Y") startDate.setFullYear(latestDate.getFullYear() - 1);
          else if (range === "3Y") startDate.setFullYear(latestDate.getFullYear() - 3);
          else if (range === "5Y") startDate.setFullYear(latestDate.getFullYear() - 5);
          else if (range === "10Y") startDate.setFullYear(latestDate.getFullYear() - 10);
          
          filtered = rawDailyData.filter(d => new Date(d.datetime) >= startDate);
      }
      
      if(filtered.length === 0) filtered = rawDailyData.slice(-5);
      renderAdvancedChart(filtered);
    }

    function calculateCAGR(years) {
        if (!rawDailyData || rawDailyData.length === 0) return null;
        
        const end = rawDailyData[rawDailyData.length - 1];
        const endDate = new Date(end.datetime);
        const startDate = new Date(endDate);
        startDate.setFullYear(endDate.getFullYear() - years);

        let start = null;
        for (let i = 0; i < rawDailyData.length; i++) {
            if (new Date(rawDailyData[i].datetime) >= startDate) {
                start = rawDailyData[i];
                break;
            }
        }
        if (!start) start = rawDailyData[0]; 

        const actualDays = (new Date(end.datetime) - new Date(start.datetime)) / (1000 * 60 * 60 * 24);
        const actualYears = actualDays / 365.25;

        if (actualYears < 0.1) return { value: 0, actualYears: 0 }; 

        const cagr = Math.pow(end.close / start.close, 1 / actualYears) - 1;
        return { value: cagr * 100, actualYears };
    }

    $("openCagrBtn")?.addEventListener("click", () => {
        if (!currentSymbol || !rawDailyData.length) {
            setStatus("Chart data not available to calculate CAGR.", "error");
            return;
        }

        const modal = $("cagrModal");
        const box = $("cagrModalBox");
        const container = $("cagrStandardResults");
        
        if (!modal || !box || !container) return;
        
        const years = [1, 3, 5, 10];
        let html = '';
        
        years.forEach(y => {
            const res = calculateCAGR(y);
            let valStr = '--';
            let color = 'text-gray-500';
            
            if (res && res.actualYears > 0.5) { 
                if (res.actualYears < y * 0.9 && y > 1) {
                    valStr = res.value.toFixed(2) + `% <span class="text-[9px] font-normal text-gray-500 dark:text-gray-400 ml-1">(Max ${res.actualYears.toFixed(1)}y)</span>`;
                } else {
                    valStr = res.value.toFixed(2) + '%';
                }
                color = res.value >= 0 ? 'text-green-700 dark:text-green-500' : 'text-red-600 dark:text-cyber-red';
            }
            
            html += `<div class="flex justify-between items-center bg-white/30 dark:bg-black/30 p-2.5 rounded-xl border border-gray-200 dark:border-white/10 shadow-sm">
                <span class="text-xs md:text-sm font-bold text-black dark:text-gray-200">${y} Year</span>
                <span class="text-sm md:text-base font-black ${color}">${valStr}</span>
            </div>`;
        });
        
        container.innerHTML = html;
        $("cagrCustomYears").value = '';
        $("cagrCustomResult").classList.add("hidden");

        modal.classList.remove("hidden");
        modal.classList.add("flex");
        setTimeout(() => {
            modal.classList.remove("opacity-0");
            box.classList.remove("scale-95");
        }, 10);
    });

    $("cagrModalClose")?.addEventListener("click", () => {
        const modal = $("cagrModal");
        const box = $("cagrModalBox");
        modal.classList.add("opacity-0");
        box.classList.add("scale-95");
        setTimeout(() => {
            modal.classList.add("hidden");
            modal.classList.remove("flex");
        }, 200);
    });

    $("cagrCustomCalcBtn")?.addEventListener("click", () => {
        const input = $("cagrCustomYears");
        const resBox = $("cagrCustomResult");
        const y = parseFloat(input.value);
        
        if (isNaN(y) || y <= 0) {
            resBox.innerHTML = `<span class="text-cyber-red font-bold text-xs">Enter a valid number of years.</span>`;
            resBox.classList.remove("hidden");
            resBox.classList.add("flex");
            return;
        }

        const res = calculateCAGR(y);
        if (!res || res.actualYears < 0.1) {
             resBox.innerHTML = `<span class="text-gray-500 font-bold text-xs">Insufficient history data.</span>`;
             resBox.classList.remove("hidden");
             resBox.classList.add("flex");
             return;
        }
        
        const color = res.value >= 0 ? 'text-green-700 dark:text-green-500' : 'text-red-600 dark:text-cyber-red';
        let detail = '';
        if (Math.abs(res.actualYears - y) > 0.5) {
             detail = `<span class="text-[9px] md:text-[10px] text-gray-500 uppercase font-semibold">Max available history: ${res.actualYears.toFixed(1)} Years</span>`;
        }

        resBox.innerHTML = `
            <span class="text-[10px] md:text-xs text-black dark:text-gray-300 font-bold uppercase tracking-widest">${y} Year CAGR</span>
            <span class="text-xl md:text-2xl font-black ${color}">${res.value.toFixed(2)}%</span>
            ${detail}
        `;
        resBox.classList.remove("hidden");
        resBox.classList.add("flex");
    });

    function getFundamentalCAGR(metricObj, years) {
        const data = apiCache[currentSymbol]?.financials?.ann;
        if (!data || data.length === 0) return null;
        
        const sorted = [...data].sort((a,b) => Number(String(a.fiscalDateEnding).substring(0,4)) - Number(String(b.fiscalDateEnding).substring(0,4)));
        
        let endObj = null, startObj = null;
        let endVal = 0, startVal = 0;
        
        for (let i = sorted.length - 1; i >= 0; i--) {
            const yr = Number(String(sorted[i].fiscalDateEnding).substring(0,4));
            if (yr <= CURRENT_YEAR) {
                const val = metricObj.fn ? metricObj.fn(sorted[i]) : getVal(sorted[i], metricObj.k);
                if (val !== 0) { endObj = sorted[i]; endVal = val; break; }
            }
        }
        if (!endObj) return null;
        
        const endYear = Number(String(endObj.fiscalDateEnding).substring(0,4));
        const targetStartYear = endYear - years;
        
        for (let i = 0; i < sorted.length; i++) {
            const yr = Number(String(sorted[i].fiscalDateEnding).substring(0,4));
            if (yr >= targetStartYear) {
                startObj = sorted[i];
                startVal = metricObj.fn ? metricObj.fn(sorted[i]) : getVal(sorted[i], metricObj.k);
                break;
            }
        }
        
        if (!startObj) return null;
        if (startVal <= 0 || endVal <= 0) return { error: "N/A (Neg Base)" };
        
        const actualYears = endYear - Number(String(startObj.fiscalDateEnding).substring(0,4));
        if (actualYears < 0.5) return null;
        
        const cagr = (Math.pow(endVal / startVal, 1 / actualYears) - 1) * 100;
        return { value: cagr, actualYears };
    }

    function getValuationCAGR(prop, years) {
        const hist = apiCache[currentSymbol]?.valuation?.history;
        if (!hist || hist.length === 0) return null;
        
        const sorted = [...hist].sort((a,b) => new Date(a.date) - new Date(b.date));
        
        let endObj = null, startObj = null;
        let endVal = 0, startVal = 0;
        
        for (let i = sorted.length - 1; i >= 0; i--) {
            if (sorted[i][prop] !== undefined && sorted[i][prop] !== null && sorted[i][prop] !== 0) {
                endObj = sorted[i];
                endVal = sorted[i][prop];
                break;
            }
        }
        if (!endObj) return null;
        
        const endDate = new Date(endObj.date);
        const targetStartDate = new Date(endDate);
        targetStartDate.setFullYear(endDate.getFullYear() - years);
        
        for (let i = 0; i < sorted.length; i++) {
            if (new Date(sorted[i].date) >= targetStartDate && sorted[i][prop] !== undefined && sorted[i][prop] !== null && sorted[i][prop] !== 0) {
                startObj = sorted[i];
                startVal = sorted[i][prop];
                break;
            }
        }
        
        if (!startObj) return null;
        if (startVal <= 0 || endVal <= 0) return { error: "N/A (Neg Base)" };
        
        const actualYears = (endDate - new Date(startObj.date)) / (1000 * 60 * 60 * 24 * 365.25);
        if (actualYears < 0.5) return null;
        
        const cagr = (Math.pow(endVal / startVal, 1 / actualYears) - 1) * 100;
        return { value: cagr, actualYears };
    }

    function renderCompCagrRow(label, yearsArr, type, keysOrProp) {
        const bgClass = "bg-white/30 dark:bg-black/20";
        let html = `<tr class="border-b border-gray-200 dark:border-white/10 last:border-0 hover:bg-gray-100 dark:hover:bg-white/5 transition-colors">
            <td class="py-3 px-3 md:px-4 font-bold text-gray-900 dark:text-gray-100 border-r border-gray-200 dark:border-white/10 ${bgClass}">${label}</td>`;
        
        yearsArr.forEach((y, i) => {
            
            let res = null;
            if (type === 'price') res = calculateCAGR(y);
            else if (type === 'fund') res = getFundamentalCAGR(keysOrProp, y);
            else if (type === 'val') res = getValuationCAGR(keysOrProp, y);
            
            if (!res) {
                html += `<td class="py-3 px-3 md:px-4 text-right font-medium text-gray-400 dark:text-gray-600 ${bgClass}">--</td>`;
            } else if (res.error) {
                html += `<td class="py-3 px-3 md:px-4 text-right font-medium text-gray-500 text-[10px] ${bgClass}" title="Cannot calculate CAGR with negative start/end values">${res.error}</td>`;
            } else {
                const isPos = res.value >= 0;
                const color = isPos ? 'text-green-700 dark:text-green-500' : 'text-red-600 dark:text-cyber-red';
                const warn = (res.actualYears < y * 0.8 && y > 1) ? `<span class="block text-[9px] text-gray-500 font-normal leading-none mt-1" title="Based on ${res.actualYears.toFixed(1)} years of data">(${res.actualYears.toFixed(1)}y max)</span>` : '';
                html += `<td class="py-3 px-3 md:px-4 text-right font-bold ${color} tabular-nums ${bgClass}">${res.value.toFixed(2)}% ${warn}</td>`;
            }
        });
        html += `</tr>`;
        return html;
    }

    $("openComprehensiveCagrBtn")?.addEventListener("click", () => {
        if (!currentSymbol) {
            setStatus("Search a ticker first.", "error");
            return;
        }

        const modal = $("compCagrModal");
        const box = $("compCagrModalBox");
        
        if (!modal || !box) return;
        
        updateCompCagrTable();

        modal.classList.remove("hidden");
        modal.classList.add("flex");
        setTimeout(() => {
            modal.classList.remove("opacity-0");
            box.classList.remove("scale-95");
        }, 10);
    });

    $("compCagrCustomInput")?.addEventListener("change", updateCompCagrTable);
    $("compCagrCustomInput")?.addEventListener("keydown", (e) => { if (e.key === "Enter") updateCompCagrTable(); });
    $("compCagrCustomBtn")?.addEventListener("click", updateCompCagrTable);

    function updateCompCagrTable() {
        const tbody = $("compCagrTableBody");
        if(!tbody) return;
        const customVal = parseFloat($("compCagrCustomInput")?.value) || 10;
        const yearsArr = [1, 3, 5, customVal];
        
        let html = '';
        html += renderCompCagrRow("Stock Price", yearsArr, 'price', null);
        html += renderCompCagrRow("Total Revenue", yearsArr, 'fund', metrics.income["REVENUE"]);
        html += renderCompCagrRow("Net Income", yearsArr, 'fund', metrics.income["NET INCOME"]);
        html += renderCompCagrRow("Free Cash Flow", yearsArr, 'fund', metrics.income["FREE CASH FLOW"]);
        
        tbody.innerHTML = html;
    }

    $("compCagrModalClose")?.addEventListener("click", () => {
        const modal = $("compCagrModal");
        const box = $("compCagrModalBox");
        modal.classList.add("opacity-0");
        box.classList.add("scale-95");
        setTimeout(() => {
            modal.classList.add("hidden");
            modal.classList.remove("flex");
        }, 200);
    });

    function renderAdvancedChart(data) {
      if (tdChartInstance) tdChartInstance.destroy();
      const canvas = $("tdStockChart");
      if(!canvas) return;
      
      const ctx = canvas.getContext("2d");
      const parsed = data.map(d => ({ x: d.datetime, y: parseFloat(d.close) }));

      const firstClose = parsed[0]?.y || 0;
      const lastClose = parsed[parsed.length - 1]?.y || 0;
      const isPositive = lastClose >= firstClose;
      const lineColor = isPositive ? "#2ee37e" : "#ff2d2d";
      const bgColor = isPositive ? "rgba(46, 227, 126, 0.1)" : "rgba(255, 45, 45, 0.1)";

      tdChartInstance = new Chart(ctx, {
        type: 'line',
        data: { 
            labels: data.map(d=>d.datetime), 
            datasets: [{ 
                data: parsed, 
                borderColor: lineColor, 
                backgroundColor: bgColor, 
                borderWidth: 2, 
                fill: true,
                pointRadius: 0,
                pointHoverRadius: 5,
                tension: 0.1
            }] 
        },
        options: {
          responsive: true, maintainAspectRatio: false,
          animation: false,
          normalized: true,
          plugins: { legend: { display: false }, zoom: { pan: { enabled: true, mode: 'x', modifierKey: null }, zoom: { wheel: { enabled: true }, mode: 'x' } } },
          scales: { 
              y: { position: 'right', grid: { color: getGridColor() }, ticks: { color: getTextColor() } }, 
              x: { grid: { display: false }, ticks: { maxTicksLimit: window.innerWidth < 640 ? 5 : 10, maxRotation: 45, minRotation: 45, color: getTextColor() } } 
          },
          interaction: { mode: 'index', intersect: false }
        }
      });
    }

    $("fullscreenBtn")?.addEventListener("click", () => {
      const wrap = $("chartContainer"); 
      if(!wrap) return;
      wrap.classList.toggle("pseudo-fullscreen");
      const btn = $("fullscreenBtn");
      if(btn) {
          if (wrap.classList.contains("pseudo-fullscreen")) {
              btn.innerHTML = '<i class="ph-bold ph-x text-xl md:text-2xl text-cyber-red drop-shadow-md" title="Exit Fullscreen"></i>';
          } else {
              btn.innerHTML = '<i class="ph-bold ph-arrows-out-simple text-base md:text-lg" title="Fullscreen"></i>';
          }
      }
      if (tdChartInstance) tdChartInstance.resize();
    });
    
    document.addEventListener("keydown", e => {
      const wrap = $("chartContainer");
      if (e.key === "Escape" && wrap && wrap.classList.contains("pseudo-fullscreen")) {
        wrap.classList.remove("pseudo-fullscreen");
        if($("fullscreenBtn")) $("fullscreenBtn").innerHTML = '<i class="ph-bold ph-arrows-out-simple text-base md:text-lg" title="Fullscreen"></i>';
        if (tdChartInstance) tdChartInstance.resize();
      }
    });

    const openSettingsModal = () => {
      if($("eulerpoolKeyInput")) $("eulerpoolKeyInput").value = localStorage.getItem("ra_eulerpool_key") || DEFAULT_EULERPOOL_KEY;
      if($("finnhubKeyInput")) $("finnhubKeyInput").value = localStorage.getItem("ra_finnhub_key") || DEFAULT_FINNHUB_KEY;
      if($("fmpKeyInput")) $("fmpKeyInput").value = localStorage.getItem("ra_fmp_key") || DEFAULT_FMP_KEY;
      if($("geminiKeyInput")) $("geminiKeyInput").value = localStorage.getItem("ra_gemini_key") || DEFAULT_GEMINI_KEY;
      if($("alpacaKeyInput")) $("alpacaKeyInput").value = localStorage.getItem("ra_alpaca_key") || DEFAULT_ALPACA_KEY;
      if($("alpacaSecretInput")) $("alpacaSecretInput").value = localStorage.getItem("ra_alpaca_secret") || DEFAULT_ALPACA_SECRET;
      if($("settingsPanel")) {
          $("settingsPanel").classList.remove("hidden"); 
          $("settingsPanel").classList.add("flex");
      }
    };
    $("settingsButton")?.addEventListener("click", openSettingsModal);
    $("settingsButtonMobile")?.addEventListener("click", openSettingsModal);
    
    $("settingsClose")?.addEventListener("click", () => { 
        if($("settingsPanel")) {
            $("settingsPanel").classList.add("hidden"); 
            $("settingsPanel").classList.remove("flex"); 
        }
    });

    document.querySelector("[data-save-key='ft']")?.addEventListener("click", () => {
      if($("eulerpoolKeyInput")) localStorage.setItem("ra_eulerpool_key", $("eulerpoolKeyInput").value);
      if($("finnhubKeyInput")) localStorage.setItem("ra_finnhub_key", $("finnhubKeyInput").value);
      if($("fmpKeyInput")) localStorage.setItem("ra_fmp_key", $("fmpKeyInput").value);
      if($("geminiKeyInput")) localStorage.setItem("ra_gemini_key", $("geminiKeyInput").value);
      if($("alpacaKeyInput")) localStorage.setItem("ra_alpaca_key", $("alpacaKeyInput").value);
      if($("alpacaSecretInput")) localStorage.setItem("ra_alpaca_secret", $("alpacaSecretInput").value);
      setStatus("API Keys Saved successfully.", "success");
      if($("settingsClose")) $("settingsClose").click();
    });

    try {
      watchlists = JSON.parse(localStorage.getItem('ra_watchlists')) || [];
    } catch(e) {
      watchlists = [];
    }

    const nasdaq100Symbols = ["AAPL","MSFT","NVDA","AMZN","META","GOOGL","GOOG","TSLA","AVGO","COST","PEP","ASML","AMD","TMUS","CSCO","NFLX","ADBE","INTC","TXN","QCOM","HON","AMGN","INTU","ISRG","AMAT","CMCSA","BKNG","SBUX","GILD","VRTX","MDLZ","ADP","REGN","PANW","MU","SNPS","LRCX","CDNS","KLAC","CSX","MELI","MAR","ABNB","ORLY","CTAS","WDAY","CRWD","NXPI","PCAR","DXCM","PAYX","MCHP","EA","ROST","KHC","IDXX","ODFL","AZO","BIIB","MRVL","CHTR","CTSH","FAST","WBD","VRSK","ILMN","CSGP","ON","CEG","BKR","DDOG","ENPH","TEAM","ALGN","ZS","EBAY","NTES","SIRI","ZM","CPRT","MTCH","FANG","ANSS","VRSN","SGEN","SWKS","WBA","DLTR","XEL","LULU","MDB","EXC","GFS","BIDU","JD","LCID","TTD","PDD"];

    if (!watchlists || !watchlists.find(w => w.id === 'wl_default')) {
      const existingCustom = watchlists ? watchlists.filter(w => !['wl_nasdaq100', 'wl_sp500', 'wl_default', 'wl_others'].includes(w.id)) : [];
      watchlists = [{ id: 'wl_default', name: 'My Watchlist', symbols: ['AAPL', 'MSFT', 'NVDA'] }, { id: 'wl_others', name: 'Others', symbols: ['TSM', 'BABA', 'NVO', 'WMT'] }, ...existingCustom];
    }
    
    if (!watchlists.find(w => w.id === 'wl_nasdaq100')) {
        watchlists.unshift({ id: 'wl_nasdaq100', name: 'NASDAQ 100', symbols: nasdaq100Symbols, locked: true });
    }

    localStorage.setItem('ra_watchlists', JSON.stringify(watchlists));
    activeWatchlistId = watchlists.length ? watchlists[0].id : null;

