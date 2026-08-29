    async function loadFinancials(sym) {
      try {
        setStatus("Fetching Statements...", "loading");
        
        const fetchEulerpool = async (paths, isQtr = false) => {
            for (let p of paths) {
                try {
                    let endpoint = p.startsWith("http") ? new URL(p).pathname + new URL(p).search : `/api/1/equity/${p}/${sym}`;
                    if (isQtr && !endpoint.includes("period=quarter")) {
                        endpoint += endpoint.includes('?') ? "&period=quarter&freq=Q&type=quarterly" : "?period=quarter&freq=Q&type=quarterly";
                    }
                    let r = await proxyFetch("eulerpool", endpoint, { headers: { 'Accept': 'application/json' } });
                    if (!r.ok) continue;
                    let d = await r.json();
                    
                    if (d.quarterlyReports && isQtr && Array.isArray(d.quarterlyReports) && d.quarterlyReports.length > 0) return d.quarterlyReports;
                    if (d.annualReports && !isQtr && Array.isArray(d.annualReports) && d.annualReports.length > 0) return d.annualReports;
                    if (d.quarterly && isQtr && Array.isArray(d.quarterly) && d.quarterly.length > 0) return d.quarterly;
                    if (d.annual && !isQtr && Array.isArray(d.annual) && d.annual.length > 0) return d.annual;
                    if (Array.isArray(d) && d.length > 0) return d;
                    if (d.data && Array.isArray(d.data) && d.data.length > 0) return d.data;
                    
                    if (typeof d === 'object' && Object.keys(d).length > 0) {
                        let arr = [];
                        for (let k in d) if (typeof d[k] === 'object') arr.push({...d[k], fiscalDateEnding: k});
                        if (arr.length > 0) return arr;
                    }
                } catch(e) {}
            }
            return [];
        };

        const [iData, cData, bData] = await Promise.all([
             fetchEulerpool(["incomestatement", "income-statement", "income_statement", "incomestatements", "financials/income-statement"]),
             fetchEulerpool(["cashflowstatement", "cashflow", "cash-flow", "financials/cash-flow"]),
             fetchEulerpool(["balancesheet", "balance-sheet", "financials/balance-sheet"])
        ]);
        
        const safeFmpFetch = async (endpoint) => {
            try {
                const res = await proxyFetch("fmp", `/stable/${endpoint}?symbol=${sym}&period=quarter&limit=5`);
                if (!res.ok) return [];
                const text = await res.text();
                try {
                    const data = JSON.parse(text);
                    return Array.isArray(data) ? data : [];
                } catch(e) {
                    console.error("FMP API Error:", text);
                    return [];
                }
            } catch(e) {
                return [];
            }
        };

        const [rawIQ, rawCQ, rawBQ] = await Promise.all([
            safeFmpFetch("income-statement"),
            safeFmpFetch("cash-flow-statement"),
            safeFmpFetch("balance-sheet-statement")
        ]);
        
        const iDataQ = isAuthenticQuarterly(rawIQ) ? rawIQ : [];
        const cDataQ = isAuthenticQuarterly(rawCQ) ? rawCQ : [];
        const bDataQ = isAuthenticQuarterly(rawBQ) ? rawBQ : [];
        const hasQtr = iDataQ.length > 0;

        const getDateStr = (r) => r.date || r.Date || r.period || r.Period || r.fiscalDateEnding || String(r.calendarYear || r.year || new Date().getFullYear());
        const getYear = (r) => String(getDateStr(r)).substring(0,4);

        const allYears = Array.from(new Set([
            ...iData.map(getYear), ...cData.map(getYear), ...bData.map(getYear)
        ].filter(y => y && y !== "unde" && !isNaN(Number(y))))).sort((a,b) => b - a).slice(0, 25);

        const mergedAnn = [];
        allYears.forEach(yStr => {
            const i = iData.find(r => getYear(r) === yStr) || {};
            const c = cData.find(r => getYear(r) === yStr) || {};
            const b = bData.find(r => getYear(r) === yStr) || {};
            mergedAnn.push({ ...b, ...c, ...i, fiscalDateEnding: yStr });
        });

        const allQtrDates = Array.from(new Set([
            ...iDataQ.map(getDateStr), ...cDataQ.map(getDateStr), ...bDataQ.map(getDateStr)
        ].filter(y => y && y !== "unde" && !isNaN(Number(String(y).substring(0,4)))))).sort((a,b) => new Date(b) - new Date(a)).slice(0, 36);

        const mergedQtr = [];
        allQtrDates.forEach(dateStr => {
        const fuzzyMatch = (arr) => arr.find(r => getDateStr(r) === dateStr) || {};
            const i = fuzzyMatch(iDataQ);
            const c = fuzzyMatch(cDataQ);
            const b = fuzzyMatch(bDataQ);
            mergedQtr.push({ ...b, ...c, ...i, fiscalDateEnding: dateStr });
        });

        let scaleFactor = 1;
        if (mergedAnn.length > 0 && mergedQtr.length > 0) {
            const getRev = (r) => {
                for (let k of ["revenue", "totalrevenue", "sales", "operatingrevenue", "netrevenue"]) {
                    const nk = k.toLowerCase().replace(/[^a-z0-9]/g, '');
                    for (let rk in r) {
                        if (rk.toLowerCase().replace(/[^a-z0-9]/g, '') === nk) {
                            return parseFloat(String(r[rk]).replace(/,/g, '')) || 0;
                        }
                    }
                }
                return 0;
            };
            const recentAnnRev = Math.abs(getRev(mergedAnn.find(r => getRev(r) !== 0) || {}));
            const recentQtrRev = Math.abs(getRev(mergedQtr.find(r => getRev(r) !== 0) || {}));
            
            if (recentAnnRev > 0 && recentQtrRev > 0) {
                const ratio = (recentQtrRev * 4) / recentAnnRev;
                if (ratio > 100 && ratio < 50000) scaleFactor = 1000;
                else if (ratio >= 50000 && ratio < 50000000) scaleFactor = 1000000;
            }
        }
        
        if (scaleFactor !== 1) {
            mergedAnn.forEach(r => {
                for (let k in r) {
                    const kl = String(k).toLowerCase();
                    if (kl.includes('eps') || kl.includes('dividend') || kl.includes('margin') || kl.includes('ratio') || kl.includes('year') || kl.includes('date') || kl.includes('price') || kl === 'cik' || kl === 'symbol' || kl === 'period') continue;
                    
                    if (r[k] !== null && r[k] !== undefined) {
                        let valStr = String(r[k]).replace(/,/g, '');
                        let val = parseFloat(valStr);
                        if (!isNaN(val) && valStr.trim() !== '') {
                            r[k] = val * scaleFactor;
                        }
                    }
                }
            });
        }

        const getGross = (r) => {
            for (let k of ["grossprofit", "grossincome", "gross"]) {
                const nk = k.toLowerCase().replace(/[^a-z0-9]/g, '');
                for (let rk in r) {
                    if (rk.toLowerCase().replace(/[^a-z0-9]/g, '') === nk) {
                        return parseFloat(String(r[rk]).replace(/,/g, '')) || 0;
                    }
                }
            }
            return 0;
        };

        let maxHistYear = 0;
        let hasAnyGross = false;
        mergedAnn.forEach(r => {
            const yr = Number(String(r.fiscalDateEnding).substring(0,4));
            const gross = Math.abs(getGross(r));
            if (gross > 0) {
                hasAnyGross = true;
                if (yr > maxHistYear) maxHistYear = yr;
            }
        });
        
        let histYear = hasAnyGross && maxHistYear > 0 ? maxHistYear : CURRENT_YEAR;

        apiCache[sym].financials = { ann: mergedAnn, qtr: mergedQtr, scale: 1, hasQtr, histYear }; 
        
        const displayYears = mergedAnn.map(r => Number(r.fiscalDateEnding)).sort((a,b)=>b-a);
        initSliders(displayYears.length ? displayYears : [CURRENT_YEAR]);
        
        if (!iData.length && !iDataQ.length) setStatus("Data unavailable for this symbol.");
        else setStatus("Data loaded successfully.", "success");
        
        if (currentAppView === "statements") { 
            if (currentStatementType === "margins") { if (typeof renderSankeyChart === 'function') renderSankeyChart(); } 
            else { if (typeof renderGraphView === 'function') renderGraphView(); }
        }

      } catch (e) { 
        setStatus("Error fetching financials.", "error"); 
      }
    }

    function initSliders(years) {
      sliderLabels = [...years.map(String)];
      const maxIdx = Math.max(0, Math.min(24, sliderLabels.length - 1));
      
      const histYear = apiCache[currentSymbol]?.financials?.histYear || CURRENT_YEAR;
      let currentYearIdx = 0;
      for (let i = 0; i < sliderLabels.length; i++) {
          if (Number(sliderLabels[i]) <= histYear) {
              currentYearIdx = i;
              break;
          }
      }
      
      [$("yearSlider"), $("visualsYearSlider")].forEach(el => {
        if(!el) return;
        if(el.noUiSlider) el.noUiSlider.destroy();
        noUiSlider.create(el, {
          start: [currentYearIdx, maxIdx], connect: true, step: 1, range: { min: 0, max: Math.max(1, sliderLabels.length - 1) },
          tooltips: [{to: v => sliderLabels[Math.round(v)] || ''}, {to: v => sliderLabels[Math.round(v)] || ''}]
        });
        
        el.noUiSlider.on("set", (vals) => {
          let [a,b] = vals.map(Math.round);
          if (el.id === "yearSlider") {
              if (selectedYearRange[0] !== a || selectedYearRange[1] !== b) {
                  selectedYearRange = [Math.min(a,b), Math.max(a,b)];
                  if ($("visualsYearSlider")?.noUiSlider) {
                      $("visualsYearSlider").noUiSlider.set(selectedYearRange);
                  }
                  if (currentAppView === "statements") renderStatements();
              }
          } else if (el.id === "visualsYearSlider") {
              if (selectedVisualsYearRange[0] !== a || selectedVisualsYearRange[1] !== b) {
                  selectedVisualsYearRange = [Math.min(a,b), Math.max(a,b)];
                  if ($("yearSlider")?.noUiSlider) {
                      $("yearSlider").noUiSlider.set(selectedVisualsYearRange);
                  }
                  if (typeof updateVisualsChart === "function") updateVisualsChart();
              }
          }
        });
      });
      selectedYearRange = [currentYearIdx, maxIdx];
      selectedVisualsYearRange = [currentYearIdx, maxIdx];
      if (currentAppView === "statements") {
        renderStatements();
        if (currentStatementType === "margins") { if (typeof renderSankeyChart === 'function') renderSankeyChart(); } 
        else { if (typeof renderGraphView === 'function') renderGraphView(); }
      }
      if (currentAppView === "valuation" && typeof renderValuation === 'function') {
        renderValuation();
      }
    }

    function getTTMRow(qtrData) {
      if (!qtrData || qtrData.length < 4) return null;
      const last4 = qtrData.slice(0, 4);
      const ttmRow = { fiscalDateEnding: "TTM", isTTM: true };
      
      const keys = new Set();
      last4.forEach(q => Object.keys(q).forEach(k => keys.add(k)));
      
      keys.forEach(k => {
          if (['date', 'fiscalDateEnding', 'period', 'symbol', 'reportedCurrency', 'cik', 'fillingDate', 'acceptedDate', 'calendarYear', 'fiscalYear'].includes(k)) return;
          
          if (k.toLowerCase().includes('shares')) {
              ttmRow[k] = last4[0][k]; 
          } else {
              const vals = last4.map(q => q[k]).filter(v => typeof v === 'number');
              if (vals.length === 4) {
                  ttmRow[k] = vals.reduce((a,b) => a+b, 0);
              } else if (vals.length > 0) {
                  ttmRow[k] = vals[0]; 
              }
          }
      });
      return ttmRow;
    }

    function getFilteredFin(rangeOverride = null) {
      const data = apiCache[currentSymbol]?.financials;
      if (!data) return [];
      const range = rangeOverride || selectedYearRange;
      const labels = sliderLabels.slice(range[0], range[1] + 1).map(String);
      
      let qtrData = data.qtr;
      let annData = data.ann;
      
      // Remove EST for balance and cashflow
      if (currentStatementType === "balance" || currentStatementType === "cashflow") {
          const histYear = data.histYear || CURRENT_YEAR;
          qtrData = qtrData.filter(r => Number(String(r.fiscalDateEnding).substring(0,4)) <= histYear);
          annData = annData.filter(r => Number(String(r.fiscalDateEnding).substring(0,4)) <= histYear);
      }
      
      if (currentPeriod === "quarterly") {
          return qtrData.filter(r => labels.includes(String(r.fiscalDateEnding).substring(0,4)));
      }
      const filteredAnn = annData.filter(r => labels.includes(String(r.fiscalDateEnding).substring(0,4)));
      
      // Add TTM only if not balance or cashflow
      if (currentStatementType !== "balance" && currentStatementType !== "cashflow") {
          const ttmRow = getTTMRow(data.qtr);
          if (ttmRow) {
              const histYear = data.histYear || CURRENT_YEAR;
              const insertIdx = filteredAnn.findIndex(r => Number(String(r.fiscalDateEnding).substring(0,4)) <= histYear);
              if (insertIdx !== -1) {
                  filteredAnn.splice(insertIdx, 0, ttmRow);
              } else {
                  filteredAnn.unshift(ttmRow);
              }
          }
      }
      return filteredAnn;
    }
