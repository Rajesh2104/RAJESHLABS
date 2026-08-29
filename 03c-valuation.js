    async function fetchValuationData(sym) {
      try {
        const [evRes, kmRes, ratRes, estRes] = await Promise.all([
            proxyFetch('fmp', `/api/v3/enterprise-values/${sym}?limit=10`).catch(()=>null),
            proxyFetch('fmp', `/api/v3/key-metrics/${sym}?limit=10`).catch(()=>null),
            proxyFetch('fmp', `/api/v3/rating/${sym}`).catch(()=>null),
            proxyFetch('fmp', `/api/v3/analyst-estimates/${sym}?limit=10`).catch(()=>null)
        ]);

        const safeJson = async (res) => {
            if (!res) return null;
            try { return await res.json(); } catch(e) { return null; }
        };
        const evData = await safeJson(evRes);
        const kmData = await safeJson(kmRes);
        const ratData = await safeJson(ratRes);
        const estData = await safeJson(estRes);

        const getArray = (data) => Array.isArray(data) ? data : [];
        const evArr = getArray(evData);
        const kmArr = getArray(kmData);

        let valError = null;
        if (evData && evData["Error Message"]) valError = evData["Error Message"];
        else if (kmData && kmData["Error Message"]) valError = kmData["Error Message"];

        const valuationHistory = [];
        if (evArr.length > 0 || kmArr.length > 0) {
            const dates = [...new Set([...evArr.map(d=>d.date), ...kmArr.map(d=>d.date)])].sort((a,b) => new Date(b) - new Date(a));
            dates.forEach(date => {
                const ev = evArr.find(d => d.date === date) || {};
                const km = kmArr.find(d => d.date === date) || {};
                valuationHistory.push({ date, ...ev, ...km });
            });
        }

        apiCache[sym].valuation = {
            history: valuationHistory,
            error: valError,
            rating: getArray(ratData)[0] || null,
            estimates: getArray(estData)
        };
        
        if (currentAppView === "valuation") renderValuation();
      } catch (e) { console.error("Valuation fetch failed:", e); }
    }
    function renderValuation() {
      const dataArea = $("valDataArea");
      const emptyState = $("valEmptyState");
      if (!dataArea || !emptyState) return;

      const valData = apiCache[currentSymbol]?.valuation;

      if (!valData) {
          emptyState.classList.remove("hidden");
          dataArea.classList.add("hidden");
          dataArea.classList.remove("flex");
          
          emptyState.innerHTML = `
            <i class="ph-thin ph-scales text-5xl md:text-6xl text-gray-400 dark:text-gray-600 mb-2 animate-pulse"></i>
            <h3 class="font-semibold text-sm md:text-lg uppercase tracking-wide text-gray-500">Loading Valuation Data...</h3>
          `;
          return;
      }

      emptyState.classList.add("hidden");
      dataArea.classList.remove("hidden");
      dataArea.classList.add("flex");

      let html = '';

      if (valData.rating) {
          const r = valData.rating;
          let overallColor = "text-gray-500";
          if (r.ratingRecommendation && r.ratingRecommendation.includes("Buy")) overallColor = "text-green-600 dark:text-cyber-green dark:drop-shadow-[0_0_8px_rgba(46,227,126,0.5)]";
          if (r.ratingRecommendation && r.ratingRecommendation.includes("Sell")) overallColor = "text-red-600 dark:text-cyber-red dark:drop-shadow-[0_0_8px_rgba(255,45,45,0.5)]";
          
          html += `
          <div class="glass-panel rounded-2xl p-4 md:p-6 w-full flex flex-col gap-4">
              <div class="flex items-center justify-between border-b border-gray-200 dark:border-white/10 pb-4 shrink-0">
                <div class="flex items-center gap-3">
                    <i class="ph-fill ph-ranking text-2xl md:text-3xl text-cyber-blue"></i>
                    <div>
                      <h3 class="font-bold text-base md:text-lg uppercase tracking-wide text-gray-900 dark:text-white">Quantitative Valuation Rating</h3>
                      <p class="text-[10px] md:text-xs text-gray-500">Algorithmically generated score based on DCF, ROE, ROA, PE, and PB ratios.</p>
                    </div>
                </div>
                <div class="text-right">
                    <div class="text-2xl md:text-3xl font-black uppercase tracking-tight ${overallColor}">${r.ratingRecommendation || '-'}</div>
                    <div class="text-[10px] md:text-xs text-gray-500 font-bold tracking-widest uppercase mt-1">Overall Score: <span class="text-gray-900 dark:text-white">${r.ratingScore || '-'} / 5</span></div>
                </div>
              </div>
              <div class="grid grid-cols-2 md:grid-cols-5 gap-3 mt-2">
                 <div class="bg-white/30 dark:bg-black/30 rounded-xl p-3 border border-gray-200 dark:border-white/10 flex flex-col gap-1 items-center text-center hover:border-cyber-blue/50 transition-colors shadow-sm">
                    <span class="text-[9px] md:text-[10px] text-gray-500 font-bold uppercase tracking-widest">DCF Valuation</span>
                    <span class="text-sm md:text-base font-bold text-gray-900 dark:text-gray-100">${r.ratingDetailsDCFRecommendation || '-'}</span>
                 </div>
                 <div class="bg-white/30 dark:bg-black/30 rounded-xl p-3 border border-gray-200 dark:border-white/10 flex flex-col gap-1 items-center text-center hover:border-cyber-blue/50 transition-colors shadow-sm">
                    <span class="text-[9px] md:text-[10px] text-gray-500 font-bold uppercase tracking-widest">ROE Rating</span>
                    <span class="text-sm md:text-base font-bold text-gray-900 dark:text-gray-100">${r.ratingDetailsROERecommendation || '-'}</span>
                 </div>
                 <div class="bg-white/30 dark:bg-black/30 rounded-xl p-3 border border-gray-200 dark:border-white/10 flex flex-col gap-1 items-center text-center hover:border-cyber-blue/50 transition-colors shadow-sm">
                    <span class="text-[9px] md:text-[10px] text-gray-500 font-bold uppercase tracking-widest">ROA Rating</span>
                    <span class="text-sm md:text-base font-bold text-gray-900 dark:text-gray-100">${r.ratingDetailsROARecommendation || '-'}</span>
                 </div>
                 <div class="bg-white/30 dark:bg-black/30 rounded-xl p-3 border border-gray-200 dark:border-white/10 flex flex-col gap-1 items-center text-center hover:border-cyber-blue/50 transition-colors shadow-sm">
                    <span class="text-[9px] md:text-[10px] text-gray-500 font-bold uppercase tracking-widest">P/E Rating</span>
                    <span class="text-sm md:text-base font-bold text-gray-900 dark:text-gray-100">${r.ratingDetailsPERecommendation || '-'}</span>
                 </div>
                 <div class="bg-white/30 dark:bg-black/30 rounded-xl p-3 border border-gray-200 dark:border-white/10 flex flex-col gap-1 items-center text-center hover:border-cyber-blue/50 transition-colors shadow-sm">
                    <span class="text-[9px] md:text-[10px] text-gray-500 font-bold uppercase tracking-widest">P/B Rating</span>
                    <span class="text-sm md:text-base font-bold text-gray-900 dark:text-gray-100">${r.ratingDetailsPBRecommendation || '-'}</span>
                 </div>
              </div>
          </div>
          `;
      }

      const yearsArr = [1, 3, 5, 10];
      html += `
      <div class="glass-panel rounded-2xl p-4 md:p-6 w-full flex flex-col gap-4 mt-2 mb-2">
          <div class="flex items-center gap-3 border-b border-gray-200 dark:border-white/10 pb-4 shrink-0">
            <i class="ph-fill ph-trend-up text-2xl md:text-3xl text-green-600 dark:text-cyber-green"></i>
            <div>
              <h3 class="font-bold text-base md:text-lg uppercase tracking-wide text-gray-900 dark:text-white">Comprehensive CAGR Analysis</h3>
              <p class="text-[10px] md:text-xs text-gray-500">Compound Annual Growth Rates for key fundamentals and price.</p>
            </div>
          </div>
          <div class="overflow-x-auto hide-scroll-x flex-1">
              <table class="responsive-table w-full text-left border-collapse text-xs md:text-sm min-w-[600px]">
                  <thead>
                      <tr>
                          <th class="text-green-700 dark:text-cyber-green font-bold uppercase tracking-wide text-[10px] md:text-xs bg-white/30 dark:bg-black/30 rounded-tl-lg">Metric</th>
                          <th class="text-green-700 dark:text-cyber-green font-bold uppercase tracking-wide text-[10px] md:text-xs bg-white/30 dark:bg-black/30 text-right">1 Year</th>
                          <th class="text-green-700 dark:text-cyber-green font-bold uppercase tracking-wide text-[10px] md:text-xs bg-white/30 dark:bg-black/30 text-right">3 Year</th>
                          <th class="text-green-700 dark:text-cyber-green font-bold uppercase tracking-wide text-[10px] md:text-xs bg-white/30 dark:bg-black/30 text-right">5 Year</th>
                          <th class="text-green-700 dark:text-cyber-green font-bold uppercase tracking-wide text-[10px] md:text-xs bg-white/30 dark:bg-black/30 text-right rounded-tr-lg">10 Year</th>
                      </tr>
                  </thead>
                  <tbody class="table-row-group">
                      ${renderCompCagrRow("Stock Price", yearsArr, 'price', null)}
                      ${renderCompCagrRow("Total Revenue", yearsArr, 'fund', metrics.income["REVENUE"])}
                      ${renderCompCagrRow("Net Income", yearsArr, 'fund', metrics.income["NET INCOME"])}
                      ${renderCompCagrRow("EPS", yearsArr, 'fund', metrics.income["EPS"])}
                      ${renderCompCagrRow("Free Cash Flow", yearsArr, 'fund', metrics.income["FREE CASH FLOW"])}
                  </tbody>
              </table>
          </div>
      </div>
      `;
      const valHistory = apiCache[currentSymbol]?.valuation?.history || [];
      let fmpEstData = apiCache[currentSymbol]?.fmpEstimates || [];
      const eulerData = apiCache[currentSymbol]?.financials?.ann || [];
      const currentHistYear = apiCache[currentSymbol]?.financials?.histYear || (typeof CURRENT_YEAR !== 'undefined' ? CURRENT_YEAR : new Date().getFullYear());
      const finData = apiCache[currentSymbol]?.financials?.ann || [];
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
      
      const ttmRow = typeof getTTMRow === 'function' ? getTTMRow(apiCache[currentSymbol]?.financials?.qtr) : null;
      if (ttmRow) {
          estData.unshift(ttmRow);
      }
      
      const finScale = 1;

      const pData = apiCache[currentSymbol]?.profile?.p || {};
      const qData = apiCache[currentSymbol]?.profile?.q || {};
      const actualPrice = parseFloat(qData.price || qData.c || pData.price || 0);
      let customPrice = apiCache[currentSymbol]?.customPrice;
      if (customPrice === undefined) customPrice = actualPrice;

      let epsTTM = pData.eps;
      let actualPE = (actualPrice && epsTTM && epsTTM > 0) ? (actualPrice / epsTTM) : (pData.pe || 0);
      let customPE = (customPrice && epsTTM && epsTTM > 0) ? (customPrice / epsTTM) : actualPE;

      html += `
      <div class="glass-panel rounded-2xl p-4 md:p-6 w-full overflow-hidden flex flex-col gap-4 min-h-[300px]">
          <div class="flex items-start sm:items-center justify-between border-b border-gray-200 dark:border-white/10 pb-4 shrink-0 gap-4 flex-col lg:flex-row">
            <div class="flex items-center gap-3">
              <i class="ph-fill ph-rocket text-2xl md:text-3xl text-cyber-blue"></i>
              <div>
                <h3 class="font-bold text-base md:text-lg uppercase tracking-wide text-gray-900 dark:text-white">Financials & Estimates (2025+)</h3>
                <p class="text-[10px] md:text-xs text-gray-500">Historical data and consensus analyst estimates for key financial metrics.</p>
              </div>
            </div>
            <div class="flex items-center gap-3 shrink-0 flex-wrap justify-start lg:justify-end">
                <div class="flex items-center gap-2 bg-white/30 dark:bg-black/30 p-2 rounded-lg border border-gray-200 dark:border-white/10 shrink-0">
                   <span class="text-[10px] md:text-xs font-bold text-gray-500 uppercase tracking-widest">Share Price:</span>
                   <div class="flex items-center gap-1 bg-white/50 dark:bg-black/40 px-2 py-1 rounded border border-gray-300 dark:border-white/10 focus-within:border-cyber-blue shadow-inner transition-colors">
                      <span class="text-xs font-bold text-gray-500">$</span>
                      <input type="number" step="0.01" class="custom-price-input bg-transparent border-none text-xs md:text-sm font-bold w-20 text-gray-900 dark:text-white outline-none" value="${customPrice.toFixed(2)}">
                   </div>
                   <button class="reset-price-btn p-1 text-gray-400 hover:text-cyber-blue transition-colors cursor-pointer rounded-md hover:bg-white/10" title="Reset to Actual Price"><i class="ph-bold ph-arrow-counter-clockwise text-sm md:text-base"></i></button>
                </div>
                
                <div class="flex items-center gap-2 bg-white/30 dark:bg-black/30 p-2 rounded-lg border border-gray-200 dark:border-white/10 shrink-0 ${!epsTTM || epsTTM <= 0 ? 'opacity-50 pointer-events-none' : ''}">
                   <span class="text-[10px] md:text-xs font-bold text-gray-500 uppercase tracking-widest">P/E Ratio:</span>
                   <div class="flex items-center gap-1 bg-white/50 dark:bg-black/40 px-2 py-1 rounded border border-gray-300 dark:border-white/10 focus-within:border-cyber-blue shadow-inner transition-colors">
                      <input type="number" step="0.1" class="custom-pe-input bg-transparent border-none text-xs md:text-sm font-bold w-16 text-right text-gray-900 dark:text-white outline-none" value="${customPE ? customPE.toFixed(2) : '-'}">
                      <span class="text-xs font-bold text-gray-500">x</span>
                   </div>
                   <button class="reset-pe-btn p-1 text-gray-400 hover:text-cyber-blue transition-colors cursor-pointer rounded-md hover:bg-white/10" title="Reset to Actual P/E"><i class="ph-bold ph-arrow-counter-clockwise text-sm md:text-base"></i></button>
                </div>
            </div>
          </div>
      `;

      let runningShares = apiCache[currentSymbol]?.profile?.p?.sharesoutstanding || 0;
      const sharesMap = {};

      if (estData.length === 0) {
          html += `
          <div class="flex flex-col items-center justify-center py-12 text-center h-full">
            <i class="ph-thin ph-warning text-4xl text-gray-400 dark:text-gray-600 mb-3"></i>
            <h3 class="font-semibold text-sm uppercase tracking-wide text-gray-900 dark:text-gray-200 mb-2">Data Unavailable</h3>
            <p class="text-[10px] md:text-xs text-cyber-red max-w-xl mx-auto leading-relaxed border border-cyber-red/20 bg-cyber-red/5 px-4 py-3 rounded-lg font-medium">No financial data found to compute valuation.</p>
          </div>
          </div>`;
      } else {
          html += `
          <div class="overflow-x-auto hide-scroll-x flex-1">
              <table class="responsive-table w-full text-left border-collapse text-xs md:text-sm min-w-[500px]">
                  <thead>
                      <tr>
                          <th class="glass-metric-col min-w-[90px] max-w-[110px] md:min-w-0 md:max-w-none text-cyber-blue font-bold uppercase tracking-wide text-[10px] md:text-xs bg-white/30 dark:bg-black/30 rounded-tl-lg shadow-[4px_0_8px_-2px_rgba(0,0,0,0.1)] dark:shadow-[4px_0_8px_-2px_rgba(0,0,0,0.4)]">Metric</th>
          `;
          
          const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
          estData.forEach((row, i) => {
              const yearStr = String(row.fiscalDateEnding).substring(0,4);
              const isLast = i === estData.length - 1;
              const isEst = row.isTTM ? false : Number(yearStr) > currentHistYear;
              let displayStr = row.isTTM ? "TTM" : yearStr;
              
              if (!row.isTTM && row.fiscalDateEnding) {
                  const dStr = String(row.fiscalDateEnding);
                  if (dStr.length >= 7) {
                      const m = parseInt(dStr.substring(5,7), 10);
                      if (m >= 1 && m <= 12) {
                          displayStr = `${months[m-1]} ${yearStr}`;
                      }
                  }
              }

              html += `<th class="${row.isTTM ? 'text-cyber-blue' : 'text-cyber-blue'} font-bold uppercase tracking-wide text-[10px] md:text-xs bg-white/30 dark:bg-black/30 text-right ${isLast ? 'rounded-tr-lg' : ''}">${displayStr} ${isEst ? '(EST)' : ''}</th>`;
          });
          
          html += `
                      </tr>
                  </thead>
                  <tbody class="table-row-group">
          `;

          // Row 1: Revenue
          html += `<tr class="hover:bg-gray-100 dark:hover:bg-white/5 transition-colors border-b border-gray-200 dark:border-white/10">`;
          html += `<td class="glass-metric-col font-bold min-w-[90px] max-w-[110px] whitespace-normal text-wrap break-words md:min-w-0 md:max-w-none md:whitespace-nowrap text-[10px] leading-tight md:leading-normal md:text-sm text-gray-900 dark:text-gray-100 shadow-[4px_0_8px_-2px_rgba(0,0,0,0.1)] dark:shadow-[4px_0_8px_-2px_rgba(0,0,0,0.4)] border-r border-gray-200 dark:border-white/10">Total Revenue</td>`;
          estData.forEach(row => {
              const rowScale = finScale;
              const rev = (getVal(row, metrics.income["REVENUE"].k) || 0) * rowScale;
              html += `<td class="text-right font-bold tabular-nums ${row.isTTM ? 'text-cyber-blue' : 'text-gray-800 dark:text-gray-200'}">${rev ? fmt(rev) : '-'}</td>`;
          });
          html += `</tr>`;

          // Row 2: Net Income
          html += `<tr class="hover:bg-gray-100 dark:hover:bg-white/5 transition-colors border-b border-gray-200 dark:border-white/10">`;
          html += `<td class="glass-metric-col font-bold min-w-[90px] max-w-[110px] whitespace-normal text-wrap break-words md:min-w-0 md:max-w-none md:whitespace-nowrap text-[10px] leading-tight md:leading-normal md:text-sm text-gray-900 dark:text-gray-100 shadow-[4px_0_8px_-2px_rgba(0,0,0,0.1)] dark:shadow-[4px_0_8px_-2px_rgba(0,0,0,0.4)] border-r border-gray-200 dark:border-white/10">Net Income</td>`;
          estData.forEach(row => {
              const rowScale = finScale;
              const ni = (getVal(row, metrics.income["NET INCOME"].k) || 0) * rowScale;
              html += `<td class="text-right font-bold tabular-nums ${row.isTTM ? 'text-cyber-blue' : 'text-gray-800 dark:text-gray-200'}">${ni ? fmt(ni) : '-'}</td>`;
          });
          html += `</tr>`;

          // Row 3: Net Margin
          html += `<tr class="hover:bg-gray-100 dark:hover:bg-white/5 transition-colors border-b border-gray-200 dark:border-white/10">`;
          html += `<td class="glass-metric-col font-bold min-w-[90px] max-w-[110px] whitespace-normal text-wrap break-words md:min-w-0 md:max-w-none md:whitespace-nowrap text-[10px] leading-tight md:leading-normal md:text-sm text-gray-900 dark:text-gray-100 shadow-[4px_0_8px_-2px_rgba(0,0,0,0.1)] dark:shadow-[4px_0_8px_-2px_rgba(0,0,0,0.4)] border-r border-gray-200 dark:border-white/10">Net Margin</td>`;
          estData.forEach(row => {
              const rev = getVal(row, metrics.income["REVENUE"].k) || 0;
              const ni = getVal(row, metrics.income["NET INCOME"].k) || 0;
              const margin = rev ? (ni / rev) * 100 : 0;
              html += `<td class="text-right font-bold tabular-nums ${row.isTTM ? 'text-cyber-blue' : 'text-gray-800 dark:text-gray-200'}">${rev ? margin.toFixed(2) + '%' : '-'}</td>`;
          });
          html += `</tr>`;
          
          // Row 4: Shares Outstanding with Inputs
          let baseShares = 0;
          const pastData = finData.filter(r => Number(String(r.fiscalDateEnding).substring(0,4)) <= currentHistYear).sort((a,b) => Number(String(b.fiscalDateEnding).substring(0,4)) - Number(String(a.fiscalDateEnding).substring(0,4)));
          for (const row of pastData) {
              baseShares = (getVal(row, metrics.income["SHARES"].k) || 0) * finScale;
              if (baseShares > 0) break;
          }
          if (!baseShares) baseShares = apiCache[currentSymbol]?.profile?.p?.sharesoutstanding || 0;
          if (!apiCache[currentSymbol].sharesAdj) apiCache[currentSymbol].sharesAdj = {};

          html += `<tr class="hover:bg-gray-100 dark:hover:bg-white/5 transition-colors border-b border-gray-200 dark:border-white/10">`;
          html += `<td class="glass-metric-col font-bold min-w-[90px] max-w-[110px] whitespace-normal text-wrap break-words md:min-w-0 md:max-w-none md:whitespace-nowrap text-[10px] leading-tight md:leading-normal md:text-sm text-gray-900 dark:text-gray-100 shadow-[4px_0_8px_-2px_rgba(0,0,0,0.1)] dark:shadow-[4px_0_8px_-2px_rgba(0,0,0,0.4)] border-r border-gray-200 dark:border-white/10">Shares Outstanding <span class="text-[9px] block font-normal text-gray-500">+/- Adjust</span></td>`;
          
          if (!runningShares) runningShares = apiCache[currentSymbol]?.profile?.p?.sharesoutstanding || 0;
          if (!apiCache[currentSymbol].sharesAdj) apiCache[currentSymbol].sharesAdj = {};
          
          estData.forEach(row => {
              const rowScale = finScale;
              const yearStr = String(row.fiscalDateEnding).substring(0,4);
              const displayStr = row.isTTM ? "TTM" : yearStr;
              const yNum = Number(yearStr);
              
              if (row.isTTM || yNum <= currentHistYear) {
                  let actShares = (getVal(row, metrics.income["SHARES"].k) || 0) * rowScale;
                  if (actShares > 0) runningShares = actShares;
                  
                  sharesMap[displayStr] = runningShares;

                  html += `<td class="text-right font-bold ${row.isTTM ? 'text-cyber-blue' : 'text-gray-800 dark:text-gray-200'} align-middle">
                      <div class="flex flex-col items-end gap-1.5 py-1">
                          <span class="tabular-nums text-xs md:text-sm">${runningShares ? fmt(runningShares) : '-'}</span>
                      </div>
                  </td>`;
              } else {
                  const adj = apiCache[currentSymbol].sharesAdj[yearStr] || 0;
                  runningShares = runningShares ? runningShares * (1 + (adj / 100)) : 0;
                  
                  sharesMap[displayStr] = runningShares;

                  html += `<td class="text-right font-bold text-gray-800 dark:text-gray-200 align-middle">
                      <div class="flex flex-col items-end gap-1.5 py-1">
                          <span id="est-shares-${yearStr}" class="tabular-nums text-xs md:text-sm">${runningShares ? fmt(runningShares) : '-'}</span>
                          ${runningShares ? `
                          <div class="flex items-center justify-end gap-0.5 bg-white/50 dark:bg-black/30 rounded px-1 border border-gray-300 dark:border-white/10 w-fit focus-within:border-cyber-blue transition-colors shadow-inner">
                              <input type="number" step="0.5" class="share-adj-input bg-transparent border-none text-[10px] md:text-xs w-14 text-right outline-none text-cyber-blue font-bold p-0.5 m-0" data-year="${yearStr}" value="${adj}">
                              <span class="text-[9px] text-gray-500 font-bold">%</span>
                          </div>` : ''}
                      </div>
                  </td>`;
              }
          });
          html += `</tr>`;
          
          // Row 5: EPS
          html += `<tr class="hover:bg-gray-100 dark:hover:bg-white/5 transition-colors border-b border-gray-200 dark:border-white/10">`;
          html += `<td class="glass-metric-col font-bold min-w-[90px] max-w-[110px] whitespace-normal text-wrap break-words md:min-w-0 md:max-w-none md:whitespace-nowrap text-[10px] leading-tight md:leading-normal md:text-sm text-gray-900 dark:text-gray-100 shadow-[4px_0_8px_-2px_rgba(0,0,0,0.1)] dark:shadow-[4px_0_8px_-2px_rgba(0,0,0,0.4)] border-r border-gray-200 dark:border-white/10">Earnings Per Share (EPS)</td>`;
          
          estData.forEach(row => {
              const rowScale = finScale;
              const yearStr = String(row.fiscalDateEnding).substring(0,4);
              const displayStr = row.isTTM ? "TTM" : yearStr;
              const yNum = Number(yearStr);
              const ni = (getVal(row, metrics.income["NET INCOME"].k) || 0) * rowScale;
              const sh = sharesMap[displayStr] || 0;
              let eps = 0;

              if (row.isTTM || yNum <= currentHistYear) {
                  eps = metrics.income["EPS"].fn(row);
                  if (eps === 0 && sh !== 0) eps = ni / sh; 
              } else {
                  eps = sh ? (ni / sh) : 0;
              }

              html += `<td class="text-right font-bold ${row.isTTM ? 'text-cyber-blue' : 'text-gray-800 dark:text-gray-200'} align-middle">
                  <div class="flex flex-col items-end gap-1.5 py-2 md:py-3">
                      <span id="est-eps-${displayStr}" class="tabular-nums text-xs md:text-sm ${row.isTTM ? 'text-cyber-blue' : 'text-cyber-blue'}">${eps ? (eps < 0 ? '-$' + Math.abs(eps).toFixed(2) : '$' + eps.toFixed(2)) : '-'}</span>
                  </div>
              </td>`;
          });
          html += `</tr>`;

          // Row 6: Forward P/E
          html += `<tr class="hover:bg-gray-100 dark:hover:bg-white/5 transition-colors border-b border-gray-200 dark:border-white/10">`;
          html += `<td class="glass-metric-col font-bold min-w-[90px] max-w-[110px] whitespace-normal text-wrap break-words md:min-w-0 md:max-w-none md:whitespace-nowrap text-[10px] leading-tight md:leading-normal md:text-sm text-gray-900 dark:text-gray-100 shadow-[4px_0_8px_-2px_rgba(0,0,0,0.1)] dark:shadow-[4px_0_8px_-2px_rgba(0,0,0,0.4)] border-r border-gray-200 dark:border-white/10">Forward P/E <span class="text-[9px] block font-normal text-gray-500">Based on Share Price Input</span></td>`;
          
          estData.forEach(row => {
              const rowScale = finScale;
              const yearStr = String(row.fiscalDateEnding).substring(0,4);
              const displayStr = row.isTTM ? "TTM" : yearStr;
              const yNum = Number(yearStr);
              const ni = (getVal(row, metrics.income["NET INCOME"].k) || 0) * rowScale;
              const sh = sharesMap[displayStr] || 0;
              let eps = 0;

              if (row.isTTM || yNum <= currentHistYear) {
                  eps = metrics.income["EPS"].fn(row);
                  if (eps === 0 && sh !== 0) eps = ni / sh; 
              } else {
                  eps = sh ? (ni / sh) : 0;
              }

              let peStr = '-';
              if (customPrice > 0 && eps > 0) {
                  peStr = (customPrice / eps).toFixed(2) + 'x';
              } else if (customPrice > 0 && eps < 0) {
                  peStr = 'N/A';
              }

              html += `<td class="text-right font-bold ${row.isTTM ? 'text-cyber-blue' : 'text-gray-800 dark:text-gray-200'} align-middle">
                  <div class="flex flex-col items-end gap-1.5 py-2 md:py-3">
                      <span id="est-pe-${displayStr}" class="tabular-nums text-xs md:text-sm ${row.isTTM ? 'text-cyber-blue' : 'text-gray-900 dark:text-gray-100'}">${peStr}</span>
                  </div>
              </td>`;
          });
          html += `</tr>`;

          // Row 7: Implied Share Price
          html += `<tr class="hover:bg-gray-100 dark:hover:bg-white/5 transition-colors border-b border-gray-200 dark:border-white/10">`;
          html += `<td class="glass-metric-col font-bold min-w-[90px] max-w-[110px] whitespace-normal text-wrap break-words md:min-w-0 md:max-w-none md:whitespace-nowrap text-[10px] leading-tight md:leading-normal md:text-sm text-gray-900 dark:text-gray-100 shadow-[4px_0_8px_-2px_rgba(0,0,0,0.1)] dark:shadow-[4px_0_8px_-2px_rgba(0,0,0,0.4)] border-r border-gray-200 dark:border-white/10">Implied Share Price <span class="text-[9px] block font-normal text-gray-500">At Target P/E</span></td>`;
          
          let prevImpliedPrice = customPrice;
          const pastDataList2 = finData.filter(r => Number(String(r.fiscalDateEnding).substring(0,4)) <= currentHistYear).sort((a,b) => Number(String(b.fiscalDateEnding).substring(0,4)) - Number(String(a.fiscalDateEnding).substring(0,4)));
          const pastData2 = pastDataList2[0]; 
          if (pastData2 && customPE > 0) {
              let pastEps = metrics.income["EPS"].fn(pastData2);
              if (pastEps === 0) {
                  const ni = (getVal(pastData2, metrics.income["NET INCOME"].k) || 0) * finScale;
                  let sh = (getVal(pastData2, metrics.income["SHARES"].k) || 0) * finScale || baseShares;
                  pastEps = sh ? ni / sh : 0;
              }
              if (pastEps > 0) prevImpliedPrice = pastEps * customPE;
          }

          estData.forEach(row => {
              const rowScale = finScale;
              const yearStr = String(row.fiscalDateEnding).substring(0,4);
              const displayStr = row.isTTM ? "TTM" : yearStr;
              const yNum = Number(yearStr);
              const ni = (getVal(row, metrics.income["NET INCOME"].k) || 0) * rowScale;
              const sh = sharesMap[displayStr] || 0;
              let eps = 0;

              if (row.isTTM || yNum <= currentHistYear) {
                  eps = metrics.income["EPS"].fn(row);
                  if (eps === 0 && sh !== 0) eps = ni / sh; 
              } else {
                  eps = sh ? (ni / sh) : 0;
              }

              let impliedStr = '-';
              let diffStr = `<div id="est-implied-diff-${displayStr}" class="text-[9px] md:text-[10px] font-bold text-gray-500 mt-0.5">--</div>`;

              if (customPE > 0 && eps > 0) {
                  const impliedPrice = eps * customPE;
                  impliedStr = '$' + impliedPrice.toFixed(2);
                  if (prevImpliedPrice > 0) {
                      const diffPct = ((impliedPrice - prevImpliedPrice) / prevImpliedPrice) * 100;
                      const isPos = diffPct >= 0;
                      diffStr = `<div id="est-implied-diff-${displayStr}" class="text-[9px] md:text-[10px] font-bold mt-0.5 tabular-nums ${isPos ? 'text-green-600 dark:text-cyber-green' : 'text-red-600 dark:text-cyber-red'}">${isPos ? '+' : ''}${diffPct.toFixed(1)}%</div>`;
                  }
                  prevImpliedPrice = impliedPrice; 
              } else {
                  prevImpliedPrice = 0;
              }

              html += `<td class="text-right font-bold ${row.isTTM ? 'text-cyber-blue' : 'text-gray-800 dark:text-gray-200'} align-middle">
                  <div class="flex flex-col items-end gap-0 py-2 md:py-3">
                      <span id="est-implied-price-${displayStr}" class="tabular-nums text-sm md:text-base font-semibold ${row.isTTM ? 'text-cyber-blue' : 'text-gray-800 dark:text-gray-200'}">${impliedStr}</span>
                      ${diffStr}
                  </div>
              </td>`;
          });
          html += `</tr>`;
          html += `
                      </tbody>
                  </table>
              </div>
              `;
              
              html += `
              <div class="flex flex-col items-center gap-4 shrink-0 mt-12 w-full" id="valuationChartContainer">
                 <h3 class="text-sm font-bold text-gray-800 dark:text-gray-200 uppercase tracking-widest text-center w-full mb-2">Select Metrics to Chart</h3>
                 <div id="valChartParamButtons" class="flex flex-wrap items-center justify-center gap-2 w-full max-w-5xl mx-auto px-4">
                 </div>
                 
                 <div class="flex w-full items-center justify-between gap-4 bg-white/5 dark:bg-black/20 p-2 rounded-xl border border-gray-200 dark:border-white/10 shadow-sm flex-col lg:flex-row mt-4 max-w-5xl mx-auto">
                     <div class="flex gap-1" id="valChartTypeBtns">
                         <button data-type="line" class="val-type-btn ${window.currentValChartType==='line'||!window.currentValChartType ? 'glass-btn text-gray-900 dark:text-white px-3 py-1 text-[10px] md:text-xs font-bold rounded shadow-sm uppercase tracking-wide' : 'text-gray-500 hover:text-gray-800 dark:hover:text-white px-3 py-1 text-[10px] md:text-xs font-bold rounded uppercase tracking-wide transition-all'}">Line</button>
                         <button data-type="bar" class="val-type-btn ${window.currentValChartType==='bar' ? 'glass-btn text-gray-900 dark:text-white px-3 py-1 text-[10px] md:text-xs font-bold rounded shadow-sm uppercase tracking-wide' : 'text-gray-500 hover:text-gray-800 dark:hover:text-white px-3 py-1 text-[10px] md:text-xs font-bold rounded uppercase tracking-wide transition-all'}">Bar</button>
                     </div>
                     <div class="flex items-center gap-3 bg-white/30 dark:bg-black/30 p-2 rounded-lg border border-gray-200 dark:border-white/10 shrink-0 w-full lg:w-auto justify-between lg:justify-start">
                         <span class="text-[10px] md:text-xs font-bold text-gray-500 uppercase tracking-widest flex-shrink-0">History:</span>
                         <input type="range" id="valuationChartYearSlider" min="3" max="50" value="${window.currentValChartYears || 50}" class="flex-1 lg:w-32 h-1.5 bg-gray-300 dark:bg-white/20 rounded-lg appearance-none cursor-pointer accent-cyber-blue">
                         <span id="valuationChartYearLabel" class="text-xs font-bold text-gray-900 dark:text-white w-8 text-right flex-shrink-0">${(window.currentValChartYears || 50) >= 50 ? 'Max' : (window.currentValChartYears || 50) + 'Y'}</span>
                     </div>
                 </div>

                 <div class="flex items-center justify-center text-[10px] md:text-xs text-gray-500 italic px-4 text-center">
                     <i class="ph-fill ph-info mr-1.5"></i> Estimates (2025+) are displayed as dashed lines or faded bars.
                 </div>

               <div style="position:relative; height: 350px; min-height: 350px; width: 100%; max-width: 64rem; margin: 1rem auto 0.5rem auto;">
                  <canvas id="valuationChartCanvas"></canvas>
              </div>
          </div>
          `;
      }

      dataArea.innerHTML = html;

      // Build full dataset for the chart (Historical + Estimates)
      const fullChartData = [];
      let currentValChartYears = window.currentValChartYears || 50;
      
      // Only use estimates and TTM for the chart, no past history
      const pastDataForChart = [];
      const chartEstData = [...mappedEst].sort((a,b) => Number(String(a.fiscalDateEnding).substring(0,4)) - Number(String(b.fiscalDateEnding).substring(0,4)));
      if (ttmRow) chartEstData.unshift(ttmRow);
      
      // Compute data points for each row
      const extractRowData = (row) => {
          const rowScale = finScale;
          const yearStr = String(row.fiscalDateEnding).substring(0,4);
          const displayStr = row.isTTM ? "TTM" : yearStr;
          const yNum = Number(yearStr);
          const isEst = row.isTTM ? false : (yNum > currentHistYear);

          const res = {
              label: displayStr + (isEst ? ' (EST)' : ''),
              isEst: isEst
          };
          
          const rev = (getVal(row, metrics.income["REVENUE"].k) || 0) * rowScale;
          const ni = (getVal(row, metrics.income["NET INCOME"].k) || 0) * rowScale;
          const margin = rev ? (ni / rev) * 100 : 0;
          
          let sh = sharesMap[displayStr] || 0;
          if (!sh) sh = ((getVal(row, metrics.income["SHARES"].k) || 0) * rowScale) || baseShares;
          
          let eps = 0;
          if (row.isTTM || yNum <= currentHistYear) {
              eps = metrics.income["EPS"].fn(row);
              if (eps === 0 && sh !== 0) eps = ni / sh; 
          } else {
              eps = sh ? (ni / sh) : 0;
          }

          let pe = null;
          if (customPrice > 0 && eps > 0) {
              pe = customPrice / eps;
          }

          let impliedPrice = null;
          if (customPE > 0 && eps > 0) {
              impliedPrice = eps * customPE;
          }

          res["Revenue"] = Number.isFinite(rev) ? rev : 0;
          res["Net Income"] = Number.isFinite(ni) ? ni : 0;
          res["Net Margin"] = Number.isFinite(margin) ? margin : 0;
          res["Share Outstanding"] = Number.isFinite(sh) ? sh : 0;
          res["EPS"] = Number.isFinite(eps) ? eps : 0;
          res["Forward P/E"] = Number.isFinite(pe) ? pe : 0;
          res["Implied Share Price"] = Number.isFinite(impliedPrice) ? impliedPrice : 0;
          
          return res;
      };

      const chartHistory = pastDataForChart.map(extractRowData);
      const chartEst = chartEstData.map(extractRowData);
      
      // Store globally for the chart renderer
      window.valChartFullData = { history: chartHistory, est: chartEst };
      
      window.renderValuationChart = function(params, type) {
          try {
              if (window.valuationChartInstance) {
                  window.valuationChartInstance.destroy();
              }

              const canvas = document.getElementById("valuationChartCanvas");
              if (!canvas) return;
              const ctx = canvas.getContext("2d");
              
              Chart.defaults.font.family = "'Inter', sans-serif";
              Chart.defaults.color = getTextColor();

              const maxYears = window.currentValChartYears || 50;
              const dataHistoryToUse = window.valChartFullData.history.slice(-maxYears);
              const finalDataList = [...dataHistoryToUse, ...window.valChartFullData.est];
              
              if (finalDataList.length === 0) return;

              const labels = finalDataList.map(d => d.label || "");
              const gridCol = getGridColor();
              const textCol = getTextColor();
              const isLine = type === 'line';
              const datasets = params.map((param, i) => {
                  const paramTitle = param; // Will improve label in tooltip
                  const vals = finalDataList.map(d => d[param] || 0);

                  // Colors
                  const predefinedColors = ["#0ea5e9", "#2ee37e", "#f59e0b", "#ef4444", "#a855f7"];
                  const baseColor = predefinedColors[i % predefinedColors.length];

                  let bgCol, borderColors;
                  if (isLine) {
                      borderColors = baseColor;
                      bgCol = 'rgba(0,0,0,0)';
                  } else {
                      bgCol = finalDataList.map(d => d.isEst ? baseColor + '80' : baseColor);
                      borderColors = baseColor;
                  }

                  const segment = isLine ? {
                      borderDash: ctx => {
                          const idx = ctx.p0DataIndex;
                          return finalDataList[idx]?.isEst ? [5, 5] : [];
                      }
                  } : undefined;

                  return {
                      type: type,
                      label: paramTitle,
                      data: vals,
                      backgroundColor: bgCol,
                      borderColor: borderColors,
                      borderWidth: 2,
                      fill: isLine,
                      tension: 0.3,
                      pointRadius: isLine ? 4 : 0,
                      pointHoverRadius: 6,
                      ...(segment ? { segment } : {})
                  };
              });

              window.valuationChartInstance = new Chart(ctx, {
                  type: type,
                  data: {
                      labels: labels,
                      datasets: datasets
                  },
                  options: {
                      responsive: true,
                      maintainAspectRatio: false,
                      interaction: {
                          mode: 'index',
                          intersect: false,
                      },
                      plugins: {
                          legend: { display: true, labels: { color: textCol } },
                          tooltip: {
                              callbacks: {
                                  label: function(context) {
                                      let val = context.parsed.y;
                                      if (val === null || val === undefined) return 'N/A';
                                      let label = context.dataset.label || '';
                                      if (label.includes('Margin')) return label + ': ' + val.toFixed(2) + '%';
                                      if (label.includes('Price') || label === 'EPS') return label + ': $' + val.toFixed(2);
                                      if (label.includes('P/E')) return label + ': ' + val.toFixed(2) + 'x';
                                      return label + ': ' + fmt(val);
                                  }
                              }
                          }
                      },
                      scales: {
                          x: { 
                              grid: { color: gridCol },
                              ticks: { color: textCol }
                          },
                          y: { 
                              grid: { color: gridCol },
                              ticks: {
                                  color: textCol,
                                  callback: function(val) {
                                      return fmt(val);
                                  }
                              }
                          }
                      }
                  }
              });
          } catch (err) {
              const c = document.getElementById("valuationChartCanvas");
              if (c && c.parentElement) {
                  c.parentElement.innerHTML = `<div style="color:red; font-family:monospace; padding:20px;">Chart Error: ${err.message}<br/>${err.stack}</div>`;
              }
          }
      };

      setTimeout(() => {
          window.currentValChartParams = window.currentValChartParams || ["Revenue"];
          window.currentValChartType = window.currentValChartType || "line";
          
          const btnContainer = document.getElementById("valChartParamButtons");
          if (btnContainer) {
              const allMetrics = ["Revenue", "Net Income", "Net Margin", "Share Outstanding", "EPS", "Forward P/E", "Implied Share Price"];
              let btnHtml = "";
              allMetrics.forEach(mKey => {
                  const isSelected = window.currentValChartParams.includes(mKey);
                  const activeClass = 'val-param-btn px-3 py-1.5 rounded-full text-[10px] md:text-xs font-bold uppercase tracking-wide border transition-all bg-cyber-blue text-white shadow-md border-cyber-blue';
                  const inactiveClass = 'val-param-btn px-3 py-1.5 rounded-full text-[10px] md:text-xs font-bold uppercase tracking-wide border transition-all bg-white/5 dark:bg-black/20 text-gray-600 dark:text-gray-400 border-gray-200 dark:border-white/10 hover:bg-gray-100 dark:hover:bg-white/10';
                  btnHtml += `<button data-param="${mKey}" class="${isSelected ? activeClass : inactiveClass}">${mKey}</button>`;
              });
              btnContainer.innerHTML = btnHtml;
          }

          window.renderValuationChart(window.currentValChartParams, window.currentValChartType);

          document.querySelectorAll('.val-param-btn').forEach(btn => {
              btn.addEventListener('click', (e) => {
                  const param = e.currentTarget.dataset.param;
                  if (!window.currentValChartParams) window.currentValChartParams = ["Revenue"];
                  
                  if (window.currentValChartParams.includes(param)) {
                      window.currentValChartParams = window.currentValChartParams.filter(p => p !== param);
                  } else {
                      window.currentValChartParams.push(param);
                  }
                  
                  if (window.currentValChartParams.length === 0) window.currentValChartParams = ["Revenue"];

                  document.querySelectorAll('.val-param-btn').forEach(b => {
                      const p = b.dataset.param;
                      if (window.currentValChartParams.includes(p)) {
                          b.className = 'val-param-btn px-3 py-1.5 rounded-full text-[10px] md:text-xs font-bold uppercase tracking-wide border transition-all bg-cyber-blue text-white shadow-md border-cyber-blue';
                      } else {
                          b.className = 'val-param-btn px-3 py-1.5 rounded-full text-[10px] md:text-xs font-bold uppercase tracking-wide border transition-all bg-white/5 dark:bg-black/20 text-gray-600 dark:text-gray-400 border-gray-200 dark:border-white/10 hover:bg-gray-100 dark:hover:bg-white/10';
                      }
                  });

                  window.renderValuationChart(window.currentValChartParams, window.currentValChartType);
              });
          });

          document.querySelectorAll('.val-type-btn').forEach(btn => {
              btn.addEventListener('click', (e) => {
                  document.querySelectorAll('.val-type-btn').forEach(b => b.className = 'val-type-btn text-gray-500 hover:text-gray-800 dark:hover:text-white px-3 py-1 text-[10px] md:text-xs font-bold rounded uppercase tracking-wide transition-all');
                  e.currentTarget.className = 'val-type-btn glass-btn text-gray-900 dark:text-white px-3 py-1 text-[10px] md:text-xs font-bold rounded shadow-sm uppercase tracking-wide';
                  window.currentValChartType = e.currentTarget.dataset.type;
                  window.renderValuationChart(window.currentValChartParams, window.currentValChartType);
              });
          });

          const yearSlider = document.getElementById('valuationChartYearSlider');
          const yearLabel = document.getElementById('valuationChartYearLabel');
          if (yearSlider && yearLabel) {
              yearSlider.addEventListener('input', (e) => {
                  const val = parseInt(e.target.value);
                  yearLabel.textContent = val >= parseInt(yearSlider.max) ? 'Max' : val + 'Y';
                  window.currentValChartYears = val;
                  window.renderValuationChart(window.currentValChartParams, window.currentValChartType);
              });
              window.currentValChartYears = parseInt(yearSlider.value);
          }
      }, 50);
    }
