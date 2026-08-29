    function renderStatements() {
      const table = $("financialsTable");
      if(!table) return;

      if (currentPeriod === "quarterly" && !apiCache[currentSymbol]?.financials?.hasQtr) {
        table.innerHTML = `<tr><td colspan="100%" class='text-center p-8 md:p-16 text-gray-500 font-medium text-xs md:text-sm uppercase tracking-wide bg-white/30 dark:bg-black/30 rounded-xl border border-gray-200 dark:border-white/10'>Quarterly Data is not available for this symbol on this tier.</td></tr>`; 
        if($("sankeyWrapper")) $("sankeyWrapper").classList.add("hidden");
        return;
      }

      let data = getFilteredFin();
      if (!data.length) { 
          table.innerHTML = `<tr><td class='text-center p-8 text-gray-500 font-medium text-sm'>No ${currentPeriod} data available for this range.</td></tr>`; 
          if($("sankeyWrapper")) $("sankeyWrapper").classList.add("hidden");
          return; 
      }
      
      let mets = metrics.income;
      if (currentStatementType === "margins") mets = metrics.margins;
      else if (currentStatementType === "balance") mets = metrics.balance;
      else if (currentStatementType === "cashflow") mets = metrics.cashflow;

      let h = `<thead><tr><th class="glass-metric-col w-20 min-w-[5rem] max-w-[5rem] md:min-w-0 md:max-w-none md:w-48 text-cyber-red uppercase font-bold tracking-wide shadow-[4px_0_8px_-2px_rgba(0,0,0,0.1)] dark:shadow-[4px_0_8px_-2px_rgba(0,0,0,0.4)] md:shadow-[6px_0_12px_-4px_rgba(0,0,0,0.1)] text-[10px] md:text-sm">Metric</th>`;
      
      const histYear = apiCache[currentSymbol]?.financials?.histYear || CURRENT_YEAR;
      data.forEach(r => {
        const dStr = r.isTTM ? 'TTM' : (currentPeriod === 'annual' ? String(r.fiscalDateEnding).substring(0,4) : String(r.fiscalDateEnding).substring(0,7));
        const yNum = Number(String(r.fiscalDateEnding).substring(0,4));
        const isFuture = r.isTTM ? false : (yNum > histYear);

        let estBtn = "";
        if (yNum === histYear && !r.isTTM) {
           const isExpanded = selectedYearRange[0] === 0;
           const icon = isExpanded ? "ph-caret-right" : "ph-caret-left";
           estBtn = `<button type="button" class="show-est-btn relative z-50 shrink-0 mr-1 md:mr-1.5 inline-flex items-center justify-center w-5 h-5 md:w-6 md:h-6 rounded bg-gray-200 dark:bg-white/10 hover:bg-gray-300 dark:hover:bg-white/20 text-gray-500 hover:text-cyber-red transition-colors cursor-pointer shadow-sm" title="Toggle Estimated Data"><i class="ph-bold ${icon} text-[10px] md:text-xs pointer-events-none"></i></button>`;
        }
        
        h += `<th class="text-center tabular-nums tracking-tight ${isFuture ? 'text-gray-400 italic' : (r.isTTM ? 'text-cyber-blue font-bold' : 'text-gray-900 dark:text-gray-100')} border-b-2 border-cyber-red relative text-xs md:text-sm">
          <div class="flex items-center justify-center w-full relative z-20">
            ${estBtn}
            <span class="leading-none">${dStr}${isFuture ? ' (Est)' : ''}</span>
          </div>
        </th>`;
      });
      h += "</tr></thead><tbody class='table-row-group'>";
      
      Object.entries(mets).forEach(([lbl, m]) => {
        h += `<tr><td class="glass-metric-col font-bold w-20 min-w-[5rem] max-w-[5rem] whitespace-normal break-words md:min-w-0 md:max-w-none md:whitespace-nowrap shadow-[4px_0_8px_-2px_rgba(0,0,0,0.1)] dark:shadow-[4px_0_8px_-2px_rgba(0,0,0,0.4)] md:shadow-[6px_0_12px_-4px_rgba(0,0,0,0.1)] text-gray-800 dark:text-gray-200 tracking-tight text-[10px] leading-tight md:leading-normal md:text-sm">${lbl}</td>`;
        
        const scale = apiCache[currentSymbol]?.financials?.scale || 1;
        
        data.forEach((r, i) => {
          const val = m.fn ? m.fn(r, i, data) : getVal(r, m.k);
          
          let prvIdx = i + 1;
          // Find the next actual annual year (skip TTM)
          while (data[prvIdx] && data[prvIdx].isTTM) {
              prvIdx++;
          }
          
          const rawPrv = data[prvIdx] ? (m.fn ? m.fn(data[prvIdx], prvIdx, data) : getVal(data[prvIdx], m.k)) : null;
          const prv = rawPrv !== null ? rawPrv : null;
          
          const yNum = Number(String(r.fiscalDateEnding).substring(0,4));
          const histYear = apiCache[currentSymbol]?.financials?.histYear || CURRENT_YEAR;
          const isFuture = r.isTTM ? false : (yNum > histYear);

          let yH = "";
          if (prv !== null && prv !== 0) {
            let chg = 0;
            if (m.pct) {
                chg = val - prv;
            } else {
                chg = ((val - prv) / Math.abs(prv)) * 100;
            }
            
            if (!isNaN(chg) && chg !== 0 && (!m.pct || Math.abs(chg) > 0.01)) {
                const isPositive = chg >= 0;
                const colorClass = isPositive ? 'text-green-700 dark:text-[#4ade80] dark:drop-shadow-[0_0_2px_rgba(74,222,128,0.4)]' : 'text-red-700 dark:text-[#f87171] dark:drop-shadow-[0_0_2px_rgba(248,113,113,0.4)]';
                const formattedChg = m.pct ? Math.abs(chg).toFixed(1) : Math.abs(Math.round(chg));
                yH = `<div class="text-[9px] md:text-[10px] tabular-nums tracking-tight font-bold mt-0.5 ${colorClass}">${formattedChg}%</div>`;
            }
          }
          h += `<td class="text-center align-top border-l border-gray-200 dark:border-white/5"><div class="text-xs md:text-sm tabular-nums tracking-tight font-semibold ${isFuture ? 'text-gray-500 italic' : (r.isTTM ? 'text-cyber-blue font-bold' : 'text-gray-900 dark:text-gray-100')}">${m.pct ? val.toFixed(2)+'%' : fmt(val)}</div>${yH}</td>`;
        });
        h += "</tr>";
      });
      table.innerHTML = h + "</tbody>";
    }

    $("sankeyYearSelect")?.addEventListener("change", () => renderSankeyChart(true));

