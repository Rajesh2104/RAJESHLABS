    function syncNav() {
        const bar = document.querySelector('#primaryNav');
        const pill = document.querySelector('#nb-10-pill');
        if (!bar || !pill) return;
        const links = [...bar.querySelectorAll('.nb-10__link')];

        links.forEach(btn => {
            const view = btn.getAttribute("data-view");
            let isLocked = !currentSymbol && ["statements", "visuals", "projection", "valuation"].includes(view);

            if (isLocked) {
                btn.classList.add("locked", "opacity-40", "cursor-not-allowed");
                btn.classList.remove("text-gray-900", "dark:text-white");
                btn.style.color = "";
            } else {
                btn.classList.remove("locked", "opacity-40", "cursor-not-allowed");
            }
            
            if (view === currentAppView) {
                btn.setAttribute('aria-current', 'page');
                btn.classList.add("text-gray-900", "dark:text-white");
            } else {
                btn.removeAttribute('aria-current');
                btn.classList.remove("text-gray-900", "dark:text-white");
            }
        });

        let active = links.find(l => l.getAttribute('aria-current') === 'page') || links[0];
        
        function move(el){
            if(!el) return;
            const b = bar.getBoundingClientRect(), r = el.getBoundingClientRect();
            pill.style.left = (r.left - b.left + bar.scrollLeft) + 'px';
            pill.style.width = r.width + 'px';
        }
        
        links.forEach(l => {
            l.addEventListener('pointerenter', () => move(l));
            l.addEventListener('focus', () => move(l));
            l.addEventListener('click', e => { 
                if (l.classList.contains("locked")) return;
                links.forEach(x => {
                    x.removeAttribute('aria-current');
                    x.classList.remove("text-gray-900", "dark:text-white");
                }); 
                l.setAttribute('aria-current','page'); 
                l.classList.add("text-gray-900", "dark:text-white");
                active = l; 
            });
        });
        
        bar.addEventListener('pointerleave', () => move(active));
        requestAnimationFrame(() => move(active));
        window.addEventListener('resize', () => move(active));
    }
    
    window.addEventListener("resize", () => {
        syncNav();
        if (currentAppView === 'visuals') renderSankeyChart();
    });
    
    document.addEventListener("click", (e) => {
        // Unit buttons
        if (e.target.closest(".unit-btn")) {
            const btn = e.target.closest(".unit-btn");
            displayUnit = btn.dataset.unit;
            $$(".unit-btn").forEach(b => {
                if (b.dataset.unit === displayUnit) b.className = "unit-btn glass-btn text-gray-900 dark:text-white shadow-sm px-2 md:px-3 py-1 rounded text-[10px] md:text-xs font-bold uppercase transition-all tracking-wide";
                else b.className = "unit-btn text-gray-500 hover:text-gray-800 dark:hover:text-white px-2 md:px-3 py-1 rounded text-[10px] md:text-xs font-bold uppercase transition-all tracking-wide";
            });
            refreshAllViews();
        }
        // Period buttons
        if (e.target.closest(".period-btn")) {
            const btn = e.target.closest(".period-btn");
            currentPeriod = btn.dataset.period;
            $$(".period-btn").forEach(b => b.className = `period-btn px-2 md:px-3 py-1 text-[10px] md:text-xs font-bold rounded tracking-wide ${b.dataset.period === currentPeriod ? 'glass-btn text-gray-900 dark:text-white shadow-sm' : 'text-gray-500'}`);
            if (currentAppView === "statements") renderStatements();
            if (typeof updateVisualsChart === 'function') updateVisualsChart();
        }
        // Statement buttons
        if (e.target.closest(".stmt-btn")) {
            const btn = e.target.closest(".stmt-btn");
            currentStatementType = btn.dataset.stmt;
            $$(".stmt-btn").forEach(b => b.className = `stmt-btn px-2 md:px-3 py-1 text-[10px] md:text-xs font-bold rounded tracking-wide transition-all ${b.dataset.stmt === currentStatementType ? 'glass-btn text-gray-900 dark:text-white shadow-sm' : 'text-gray-500 hover:text-gray-800 dark:hover:text-white'}`);
            if($("statementTitle")) $("statementTitle").textContent = currentStatementType === "margins" ? "Margins Analysis" : "Income Statement";
            renderStatements();
            
            // Auto switch visual
            if ($("statementsVisualsContainer")) {
                 if (currentStatementType === "margins") {
                      $("sankeyWrapper")?.classList.remove("hidden");
                      $("sankeyWrapper")?.classList.add("flex");
                      $("incomeVisualWrapper")?.classList.add("hidden");
                      $("incomeVisualWrapper")?.classList.remove("flex");
                      if (typeof window.renderSankeyChart === 'function') window.renderSankeyChart(false);
                 } else {
                      $("incomeVisualWrapper")?.classList.remove("hidden");
                      $("incomeVisualWrapper")?.classList.add("flex");
                      $("sankeyWrapper")?.classList.remove("flex");
                      if (typeof window.renderGraphView === 'function') window.renderGraphView();
                 }
            }
        }
        // Visual Type buttons
        if (e.target.closest(".vtype-btn")) {
            const btn = e.target.closest(".vtype-btn");
            visualsChartType = btn.dataset.vtype;
            $$(".vtype-btn").forEach(b => b.className = `vtype-btn px-3 py-1.5 text-[10px] md:text-xs font-bold rounded-md uppercase tracking-wide ${b.dataset.vtype === visualsChartType ? 'glass-btn text-gray-900 dark:text-white shadow-sm' : 'text-gray-500 hover:text-gray-900 dark:hover:text-white transition-colors'}`);
            initVisualsChart(); updateVisualsChart();
        }
        // Timeframe buttons
        if (e.target.closest(".td-range-btn")) {
            const btn = e.target.closest(".td-range-btn");
            currentTdRange = btn.dataset.range;
            $$(".td-range-btn").forEach(b => b.className = `td-range-btn shrink-0 px-2 md:px-3 py-1 rounded text-[10px] md:text-xs font-bold ${b.dataset.range === currentTdRange ? 'glass-btn text-gray-900 dark:text-white shadow-sm' : 'text-gray-500 hover:text-gray-900 dark:hover:text-white'}`);
            applyTimeframe(currentTdRange);
        }
        // Expand Estimates button
        if (e.target.closest(".show-est-btn")) {
            if (sliderLabels.length === 0) return;
            let currentYearIdx = 0;
            for(let i = 0; i < sliderLabels.length; i++) {
                if (Number(sliderLabels[i]) <= CURRENT_YEAR) {
                    currentYearIdx = i;
                    break;
                }
            }
            const rightIdx = selectedYearRange[1];
            const leftIdx = selectedYearRange[0];
            let targetLeft = 0; 
            if (leftIdx === 0 && currentYearIdx > 0) targetLeft = currentYearIdx; 
            if ($("yearSlider")?.noUiSlider) $("yearSlider").noUiSlider.set([targetLeft, rightIdx]);
            if ($("visualsYearSlider")?.noUiSlider) $("visualsYearSlider").noUiSlider.set([targetLeft, rightIdx]);
        }
        
        // Reset Custom Share Price & PE Button
        if (e.target.closest(".reset-price-btn") || e.target.closest(".reset-pe-btn")) {
            if (apiCache[currentSymbol]) {
                apiCache[currentSymbol].customPrice = undefined;
                renderValuation();
            }
        }
    });

    document.addEventListener("input", (e) => {
        if (e.target.classList.contains("custom-price-input") || 
            e.target.classList.contains("custom-pe-input") || 
            e.target.classList.contains("share-adj-input")) {
            
            const isPriceInput = e.target.classList.contains("custom-price-input");
            const isPeInput = e.target.classList.contains("custom-pe-input");
            const isShareInput = e.target.classList.contains("share-adj-input");

            const epsTTM = apiCache[currentSymbol]?.profile?.p?.eps;
            const priceInp = document.querySelector(".custom-price-input");
            const peInp = document.querySelector(".custom-pe-input");
            
            if (isPriceInput && priceInp) {
                const val = parseFloat(priceInp.value) || 0;
                if (apiCache[currentSymbol]) apiCache[currentSymbol].customPrice = val;
                if (epsTTM && epsTTM > 0 && peInp) peInp.value = (val / epsTTM).toFixed(2);
            }
            else if (isPeInput && peInp) {
                const newPE = parseFloat(peInp.value) || 0;
                if (epsTTM && epsTTM > 0) {
                    const val = newPE * epsTTM;
                    if (apiCache[currentSymbol]) apiCache[currentSymbol].customPrice = val;
                    if (priceInp) priceInp.value = val.toFixed(2);
                }
            }
            else if (isShareInput) {
                const yearStr = e.target.dataset.year;
                const val = parseFloat(e.target.value) || 0;
                if (apiCache[currentSymbol]) {
                    if (!apiCache[currentSymbol].sharesAdj) apiCache[currentSymbol].sharesAdj = {};
                    apiCache[currentSymbol].sharesAdj[yearStr] = val;
                }
            }

            // Unify recalculation cascade for ALL estimated years
            const currentPE = parseFloat(peInp?.value) || 0;
            const basePrice = parseFloat(priceInp?.value) || 0;
            
            const finData = apiCache[currentSymbol]?.financials?.ann || [];
            const currentHistYear = apiCache[currentSymbol]?.financials?.histYear || (typeof CURRENT_YEAR !== 'undefined' ? CURRENT_YEAR : new Date().getFullYear());
            const rawEst = apiCache[currentSymbol]?.valuation?.estimates || [];
            let mappedEst = rawEst.map(e => ({
                fiscalDateEnding: e.date,
                revenue: e.estimatedRevenueAvg,
                netIncome: e.estimatedNetIncomeAvg,
                netIncomeLoss: e.estimatedNetIncomeAvg,
                epsdiluted: e.estimatedEpsAvg,
                weightedAverageShsOutDil: (e.estimatedNetIncomeAvg && e.estimatedEpsAvg) ? (e.estimatedNetIncomeAvg / e.estimatedEpsAvg) : 0,
                freeCashFlow: e.estimatedFreeCashFlowAvg || 0,
                operatingCashFlow: e.estimatedOperatingCashFlowAvg || 0
            })).filter(r => Number(String(r.fiscalDateEnding).substring(0,4)) > currentHistYear)
               .sort((a,b) => Number(String(b.fiscalDateEnding).substring(0,4)) - Number(String(a.fiscalDateEnding).substring(0,4)));

            if (mappedEst.length === 0) {
                mappedEst = finData.filter(r => Number(String(r.fiscalDateEnding).substring(0,4)) > currentHistYear && !r.isTTM)
                                   .sort((a,b) => Number(String(b.fiscalDateEnding).substring(0,4)) - Number(String(a.fiscalDateEnding).substring(0,4)));
            }

            const estData = [...mappedEst].sort((a,b) => Number(String(a.fiscalDateEnding).substring(0,4)) - Number(String(b.fiscalDateEnding).substring(0,4)));
            
            if (typeof getTTMRow === 'function') {
                const ttmRow = getTTMRow(apiCache[currentSymbol]?.financials?.qtr);
                if (ttmRow) estData.unshift(ttmRow);
            }
            const finScale = apiCache[currentSymbol]?.financials?.scale || 1;
            
            let runningShares = 0;
            const pastDataList = finData.filter(r => Number(String(r.fiscalDateEnding).substring(0,4)) <= currentHistYear).sort((a,b) => Number(String(b.fiscalDateEnding).substring(0,4)) - Number(String(a.fiscalDateEnding).substring(0,4)));
            for (const row of pastDataList) {
                runningShares = (getVal(row, metrics.income["SHARES"].k) || 0) * finScale;
                if (runningShares > 0) break;
            }
            if (!runningShares) runningShares = apiCache[currentSymbol]?.profile?.p?.sharesoutstanding || 0;

            // Compute immediate past year's implied price for Year-over-Year calculations
            let prevImpliedPrice = basePrice;
            const pastData = pastDataList[0]; // Baseline from most recent actual year
            if (pastData && currentPE > 0) {
                let pastEps = metrics.income["EPS"].fn(pastData);
                if (pastEps === 0) {
                    const ni = (getVal(pastData, metrics.income["NET INCOME"].k) || 0) * finScale;
                    let sh = (getVal(pastData, metrics.income["SHARES"].k) || 0) * finScale || runningShares;
                    pastEps = sh ? ni / sh : 0;
                }
                if (pastEps > 0) prevImpliedPrice = pastEps * currentPE;
            }

            estData.forEach((row, idx) => {
                const yStr = String(row.fiscalDateEnding).substring(0,4);
                const displayStr = row.isTTM ? "TTM" : yStr;
                const yNum = Number(yStr);
                
                let currentEps = 0;

                if (row.isTTM || yNum <= currentHistYear) {
                    let actShares = (getVal(row, metrics.income["SHARES"].k) || 0) * finScale;
                    if (actShares > 0) runningShares = actShares;
                    currentEps = metrics.income["EPS"].fn(row);
                    if (currentEps === 0 && runningShares !== 0) {
                         const ni = (getVal(row, metrics.income["NET INCOME"].k) || 0) * finScale;
                         currentEps = ni / runningShares;
                    }
                } else {
                    const adj = apiCache[currentSymbol]?.sharesAdj?.[yStr] || 0;
                    runningShares = runningShares * (1 + (adj / 100));
                    const span = document.getElementById(`est-shares-${displayStr}`);
                    if (span) span.textContent = fmt(runningShares, true);
                    const ni = (getVal(row, metrics.income["NET INCOME"].k) || 0) * finScale;
                    currentEps = runningShares ? (ni / runningShares) : 0;
                    const epsSpan = document.getElementById(`est-eps-${displayStr}`);
                    if (epsSpan) epsSpan.textContent = currentEps ? (currentEps < 0 ? '-$' + Math.abs(currentEps).toFixed(2) : '$' + currentEps.toFixed(2)) : '-';
                }
                
                const peSpan = document.getElementById(`est-pe-${displayStr}`);
                if (peSpan) {
                    if (basePrice > 0 && currentEps > 0) peSpan.textContent = (basePrice / currentEps).toFixed(2) + 'x';
                    else if (basePrice > 0 && currentEps < 0) peSpan.textContent = 'N/A';
                    else peSpan.textContent = '-';
                }

                const impliedSpan = document.getElementById(`est-implied-price-${displayStr}`);
                const diffSpan = document.getElementById(`est-implied-diff-${displayStr}`);
                
                if (impliedSpan) {
                    if (currentPE > 0 && currentEps > 0) {
                        const impliedPrice = currentEps * currentPE;
                        impliedSpan.textContent = '$' + impliedPrice.toFixed(2);
                        if (prevImpliedPrice > 0 && diffSpan) {
                            const diffPct = ((impliedPrice - prevImpliedPrice) / prevImpliedPrice) * 100;
                            const isPos = diffPct >= 0;
                            diffSpan.className = `text-[9px] md:text-[10px] font-bold mt-0.5 tabular-nums ${isPos ? 'text-green-600 dark:text-cyber-green' : 'text-red-600 dark:text-cyber-red'}`;
                            diffSpan.textContent = `${isPos ? '+' : ''}${diffPct.toFixed(1)}%`;
                        } else if (diffSpan) {
                            diffSpan.className = "text-[9px] md:text-[10px] font-bold text-gray-500 mt-0.5"; diffSpan.textContent = "--";
                        }
                        prevImpliedPrice = impliedPrice; // update previous price to current for next iteration
                    } else {
                        impliedSpan.textContent = '-';
                        if (diffSpan) { diffSpan.className = "text-[9px] md:text-[10px] font-bold text-gray-500 mt-0.5"; diffSpan.textContent = "--"; }
                        prevImpliedPrice = 0;
                    }
                }

                if (window.valChartFullData && window.valChartFullData.est && window.valChartFullData.est[idx]) {
                    window.valChartFullData.est[idx]["Share Outstanding"] = runningShares || 0;
                    window.valChartFullData.est[idx]["EPS"] = currentEps || 0;
                    window.valChartFullData.est[idx]["Forward P/E"] = (basePrice > 0 && currentEps > 0) ? (basePrice / currentEps) : 0;
                    window.valChartFullData.est[idx]["Implied Share Price"] = (currentPE > 0 && currentEps > 0) ? (currentEps * currentPE) : 0;
                }
            });

            if (window.renderValuationChart && window.currentValChartParams) {
                window.renderValuationChart(window.currentValChartParams, window.currentValChartType);
            }
        }
    });
