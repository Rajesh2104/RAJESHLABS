    function renderProjections() {
      const filings = apiCache[currentSymbol]?.filings || [];
      const qtrList = $("qtrFilingsList");
      const annList = $("annFilingsList");
      
      if (!qtrList || !annList) return;
      
      if (!filings.length) {
          if($("projEmptyState")) $("projEmptyState").classList.remove("hidden");
          if($("projDataArea")) {
              $("projDataArea").classList.add("hidden");
              $("projDataArea").classList.remove("flex");
          }
          return;
      }
      
      if($("projEmptyState")) $("projEmptyState").classList.add("hidden");
      if($("projDataArea")) {
          $("projDataArea").classList.remove("hidden");
          $("projDataArea").classList.add("flex");
      }
      
      const qtr = filings.filter(f => f.form === '10-Q').slice(0, 4);
      const ann = filings.filter(f => f.form === '10-K').slice(0, 2);
      
      const renderCard = (f) => `
        <div class="bg-white/30 dark:bg-black/30 border border-gray-200 dark:border-white/10 rounded-xl p-2.5 md:p-3 flex flex-col gap-2.5 md:gap-3 transition-colors hover:border-cyber-blue/50">
          <div class="flex justify-between items-center">
            <span class="text-[10px] md:text-xs font-bold bg-white/80 dark:bg-black px-2 py-1 rounded text-cyber-red shadow-sm">${f.form}</span>
            <span class="text-[9px] md:text-[10px] text-gray-500 font-bold tracking-widest uppercase">${(f.acceptedDate || f.filedDate || '').substring(0, 10)}</span>
          </div>
          <div class="flex gap-2 mt-1">
            <a href="${f.reportUrl}" target="_blank" class="flex-1 glass-btn hover:bg-gray-50 dark:hover:bg-white/10 border border-gray-200 dark:border-white/10 text-gray-800 dark:text-gray-200 text-[9px] md:text-[10px] font-bold uppercase tracking-widest py-1.5 md:py-2 rounded text-center transition-colors shadow-sm">View PDF</a>
            <button onclick="analyzeFiling('${f.form}', '${(f.acceptedDate || f.filedDate || '').substring(0, 10)}')" class="flex-1 bg-cyber-red/10 hover:bg-cyber-red/20 border border-cyber-red/20 text-cyber-red text-[9px] md:text-[10px] font-bold uppercase tracking-widest py-1.5 md:py-2 rounded text-center transition-colors">Analyze AI</button>
          </div>
        </div>
      `;
      
      qtrList.innerHTML = qtr.length ? qtr.map(renderCard).join('') : '<div class="text-xs text-gray-500 p-2 font-medium">No recent 10-Q filings found.</div>';
      annList.innerHTML = ann.length ? ann.map(renderCard).join('') : '<div class="text-xs text-gray-500 p-2 font-medium">No recent 10-K filings found.</div>';
    }

    const isAuthenticQuarterly = (arr) => {
        if(!arr || arr.length < 2) return false;
        const d1 = new Date(arr[0].date || arr[0].fiscalDateEnding || arr[0].period).getTime();
        const d2 = new Date(arr[1].date || arr[1].fiscalDateEnding || arr[1].period).getTime();
        if(isNaN(d1) || isNaN(d2)) return false;
        const days = Math.abs(d1 - d2) / 86400000;
        return days < 200; 
    };
