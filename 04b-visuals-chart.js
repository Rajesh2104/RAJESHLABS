    function renderGraphView() {
      const c = $("graphControls");
      if(!c) return;
      
      const currentType = currentStatementType || "income";
      
      if (c.dataset.renderedType !== currentType) {
        let mets = metrics.income;
        let title = "Income Statement";
        if (currentType === "margins") { mets = metrics.margins; title = "Margins"; }
        else if (currentType === "balance") { mets = metrics.balance; title = "Balance Sheet"; }
        else if (currentType === "cashflow") { mets = metrics.cashflow; title = "Cash Flow"; }
        
        let h = `<div class="flex flex-col gap-2 min-w-[120px]"><h4 class="text-cyber-red text-[10px] md:text-xs uppercase font-bold tracking-wide">${title}</h4><div class="flex flex-col gap-1">`;
        
        let first = true;
        Object.keys(mets).forEach(lbl => {
            const isChecked = first ? "checked" : "";
            h += `<label class="flex items-center gap-2 cursor-pointer text-gray-800 dark:text-gray-200"><input type="checkbox" class="vis-chk" data-lbl="${lbl}" ${isChecked}> <span class="text-xs md:text-sm font-medium tracking-tight">${lbl}</span></label>`;
            first = false;
        });
        h += `</div></div>`;
        c.innerHTML = h; 
        c.dataset.renderedType = currentType;
        
        $$(".vis-chk").forEach(el => el.addEventListener("change", updateVisualsChart));
        initVisualsChart();
      }
      updateVisualsChart();
    }

    function initVisualsChart() {
      if (visualsChartInstance) visualsChartInstance.destroy();
      const canvas = $("visualsChart");
      if(!canvas) return;
      
      const ctx = canvas.getContext("2d");
      Chart.defaults.font.family = "'Inter', sans-serif";
      Chart.defaults.color = getTextColor();
      
      const barChangePlugin = {
        id: 'barChangePlugin',
        afterDatasetsDraw(chart) {
          if (chart.config.type !== 'bar') return;
          const ctx = chart.ctx;
          chart.data.datasets.forEach((dataset, i) => {
            if (dataset.type === 'line') return;

            const meta = chart.getDatasetMeta(i);
            if (!meta.hidden) {
              meta.data.forEach((element, index) => {
                if (index > 0) {
                  const currentVal = dataset.data[index];
                  const prevVal = dataset.data[index - 1];
                  if (prevVal !== null && prevVal !== 0 && currentVal !== null && prevVal !== undefined) {
                    const pctChange = ((currentVal - prevVal) / Math.abs(prevVal)) * 100;
                    const isPositive = pctChange >= 0;
                    const text = Math.abs(Math.round(pctChange)) + '%';
                    
                    ctx.fillStyle = isPositive ? '#4ade80' : '#f87171';
                    ctx.font = 'bold 10px "Inter", sans-serif';
                    ctx.textAlign = 'center';
                    
                    if (currentVal >= 0) {
                        ctx.textBaseline = 'bottom';
                        ctx.fillText(text, element.x, element.y - 4);
                    } else {
                        ctx.textBaseline = 'top';
                        ctx.fillText(text, element.x, element.y + 4);
                    }
                  }
                }
              });
            }
          });
        }
      };

      visualsChartInstance = new Chart(ctx, {
        type: visualsChartType, data: { labels: [], datasets: [] },
        options: { 
          responsive: true, maintainAspectRatio: false, 
          plugins: { tooltip: { callbacks: { label: function(context) {
            let lbl = context.dataset.label || ''; if (lbl) lbl += ': ';
            if (context.parsed.y !== null && context.parsed.y !== undefined) {
              const chk = document.querySelector(`.vis-chk[data-lbl="${context.dataset.label}"]`);
              
              const currentType = currentStatementType || "income";
              const mets = currentType === "margins" ? metrics.margins : metrics.income;
              const m = chk ? mets[chk.dataset.lbl] : null;
              
              const isPct = m && m.pct;
              lbl += isPct ? context.parsed.y.toFixed(2) + '%' : fmt(context.parsed.y);
            }
            return lbl;
          }}}},
          scales: { 
            x: { grid: { color: getGridColor() }, ticks: { color: getTextColor(), maxTicksLimit: window.innerWidth < 640 ? 5 : 10, maxRotation: 45, minRotation: 45 } },
            y: { type: 'linear', display: true, position: 'left', grid: { color: getGridColor() }, ticks: { color: getTextColor(), callback: function(val) { return fmt(val); } } }
          } 
        },
        plugins: [barChangePlugin]
      });
    }

    function updateVisualsChart() {
      if (!visualsChartInstance) return;
      let data = [...getFilteredFin(selectedVisualsYearRange)].reverse();
      const chk = Array.from($$(".vis-chk:checked"));
      
      const histYear = apiCache[currentSymbol]?.financials?.histYear || CURRENT_YEAR;
      visualsChartInstance.data.labels = data.map(r => {
        const dStr = currentPeriod === 'annual' ? String(r.fiscalDateEnding).substring(0,4) : String(r.fiscalDateEnding).substring(0,7);
        const yNum = Number(String(r.fiscalDateEnding).substring(0,4));
        return yNum > histYear ? `${dStr} (Est)` : dStr;
      });
      
      const scale = apiCache[currentSymbol]?.financials?.scale || 1;
      
      visualsChartInstance.data.datasets = chk.map((el, i) => {
        const lbl = el.dataset.lbl;
        const effectiveType = visualsChartType;
        
        const currentType = currentStatementType || "income";
        let mets = metrics.income;
        if (currentType === "margins") mets = metrics.margins;
        else if (currentType === "balance") mets = metrics.balance;
        else if (currentType === "cashflow") mets = metrics.cashflow;
        const m = mets[lbl];
        if (!m) return null;
        
        let finalData, finalBgColors, finalBorderColors;
        const lineColors = ["#00d4ff", "#ffb800", "#ff00ff", "#00ffaa", "#ffffff", "#2ee37e"];
        const fallbackColor = lineColors[i % lineColors.length];

        const vals = data.map((r, rowIdx) => {
            return m.fn ? m.fn(r, rowIdx, data) : getVal(r, m.k);
        });

        finalBgColors = vals.map((v, idx) => {
            const isEst = Number(String(data[idx].fiscalDateEnding).substring(0,4)) > histYear;
            if (v >= 0) return isEst ? "rgba(143, 188, 143, 0.5)" : "#2ee37e";
            return isEst ? "rgba(255, 45, 45, 0.3)" : "#ff2d2d";
        });
        
        finalBorderColors = vals.map((v, idx) => {
            const isEst = Number(String(data[idx].fiscalDateEnding).substring(0,4)) > histYear;
            if (v >= 0) return isEst ? "rgba(143, 188, 143, 0.8)" : "#2ee37e";
            return isEst ? "rgba(255, 45, 45, 0.6)" : "#ff2d2d";
        });
        
        finalData = vals;

        const segment = effectiveType === "line" ? { borderDash: ctx => { const idx = ctx.p0DataIndex; return data[idx] && Number(String(data[idx].fiscalDateEnding).substring(0,4)) > histYear ? [5, 5] : []; }} : {};

        return { 
            type: effectiveType,
            label: lbl, 
            data: finalData, 
            borderColor: effectiveType === "line" ? fallbackColor : finalBorderColors, 
            backgroundColor: effectiveType === "line" ? fallbackColor+"40" : finalBgColors, 
            borderWidth: 2, 
            tension: 0.3, 
            pointRadius: 3, 
            pointHoverRadius: 4,
            fill: effectiveType === "line", 
            segment: segment, 
            spanGaps: true
        };
      }).filter(Boolean);
      visualsChartInstance.update();
    }
