    function saveWatchlists() { 
        localStorage.setItem('ra_watchlists', JSON.stringify(watchlists)); 
        if (typeof pushWatchlistsToSupabase === 'function') {
            pushWatchlistsToSupabase();
        }
    }

    function updateWlSidebar() {
      const list = $("wlSidebarList");
      if(!list) return;
      list.innerHTML = watchlists.map(w => `
        <button onclick="selectWatchlist('${w.id}')" class="text-left px-2.5 md:px-3 py-2 md:py-2.5 rounded-lg text-[10px] md:text-xs font-bold uppercase tracking-wide transition-all ${w.id === activeWatchlistId ? 'glass-btn text-gray-900 dark:text-white shadow-md' : 'bg-white/30 dark:bg-black/30 hover:bg-white/50 dark:hover:bg-white/10 text-gray-700 dark:text-gray-300'}">
          <i class="ph-bold ph-list-bullets mr-1"></i> ${w.name} 
          <span class="float-right text-[9px] md:text-[10px] tabular-nums ${w.id === activeWatchlistId ? 'text-gray-900 dark:text-white/80' : 'text-gray-400 dark:text-gray-500'} bg-black/10 dark:bg-black/30 px-1.5 md:px-2 py-0.5 rounded-full">${w.symbols.length}</span>
        </button>
      `).join('');
    }

    window.selectWatchlist = (id) => { activeWatchlistId = id; updateWlSidebar(); renderWatchlist(); };

    $("wlCreateBtn")?.addEventListener("click", () => {
      showModal({ title: "Create Watchlist", type: "prompt", onConfirm: (name) => {
        if (!name || !name.trim()) return;
        const newWl = { id: 'wl_' + Date.now(), name: name.trim(), symbols: [] };
        watchlists.push(newWl); saveWatchlists(); selectWatchlist(newWl.id);
      }});
    });

    $("wlRenameBtn")?.addEventListener("click", () => {
      const w = watchlists.find(x => x.id === activeWatchlistId); if (!w) return;
      showModal({ title: "Rename Watchlist", type: "prompt", inputVal: w.name, onConfirm: (newName) => {
        if (newName && newName.trim()) { 
            w.name = newName.trim(); 
            saveWatchlists(); 
            updateWlSidebar(); 
            if($("wlActiveTitle")) $("wlActiveTitle").textContent = w.name; 
        }
      }});
    });

    $("wlDeleteBtn")?.addEventListener("click", () => {
      const w = watchlists.find(x => x.id === activeWatchlistId); if (!w) return;
      showModal({ title: "Delete Watchlist", msg: `Are you sure you want to permanently delete "${w.name}"?`, type: "confirm", onConfirm: () => {
        watchlists = watchlists.filter(x => x.id !== activeWatchlistId);
        if (watchlists.length === 0) watchlists.push({ id: 'wl_default', name: 'My Watchlist', symbols: [] });
        activeWatchlistId = watchlists[0].id; saveWatchlists(); updateWlSidebar(); renderWatchlist();
      }});
    });

    $("wlAddBtn")?.addEventListener("click", () => {
      const input = $("wlAddInput");
      if(!input) return;
      const sym = input.value.trim().toUpperCase(); 
      if (!sym) return;
      
      const w = watchlists.find(x => x.id === activeWatchlistId);
      if (w) {
        if (!w.symbols.includes(sym)) { w.symbols.push(sym); saveWatchlists(); input.value = ''; renderWatchlist(); } 
        else { input.value = ''; setStatus(`${sym} is already in the watchlist.`, "info"); }
      }
    });

    $("wlAddInput")?.addEventListener("keydown", (e) => { 
        if (e.key === "Enter") {
            const btn = $("wlAddBtn");
            if(btn) btn.click(); 
        }
    });

    window.removeWlSymbol = (sym) => {
      showModal({ title: "Remove Symbol", msg: `Are you sure you want to remove ${sym} from this watchlist?`, type: "confirm", onConfirm: () => {
        const w = watchlists.find(x => x.id === activeWatchlistId);
        if (w && !w.locked) { w.symbols = w.symbols.filter(s => s !== sym); saveWatchlists(); renderWatchlist(); }
      }});
    };

    async function fetchWatchlistPrices(symbols) {
        if (!symbols || symbols.length === 0) return {};
        
        const results = {};
        const chunkSize = 50; 
        for (let i = 0; i < symbols.length; i += chunkSize) {
            const chunk = symbols.slice(i, i + chunkSize);
            try {
                let marketCaps = {};
                let names = {};
                try {
                    const fmpRes = await proxyFetch('fmp', `/api/v3/quote/${chunk.join(',')}`);
                    if (fmpRes.ok) {
                        const fmpData = await fmpRes.json();
                        fmpData.forEach(q => {
                            marketCaps[q.symbol] = q.marketCap || 1; 
                            names[q.symbol] = q.name || q.symbol;
                        });
                    }
                } catch(e) { console.error("FMP quote error:", e); }

                const res = await proxyFetch('alpaca', `/v2/stocks/snapshots?symbols=${chunk.join(',')}&feed=iex`);
                if (res.ok) {
                    const data = await res.json();
                    for (const sym in data) {
                        results[sym] = data[sym];
                        results[sym].marketCap = marketCaps[sym] || 1;
                        results[sym].name = names[sym] || sym;
                    }
                }
            } catch(e) { console.error("Alpaca snapshot error:", e); }
        }
        return results;
    }

    async function renderWatchlist() {
      if (!activeWatchlistId) { 
          if($("wlEmptyState")) $("wlEmptyState").classList.add("hidden"); 
          if($("wlActiveArea")) {
              $("wlActiveArea").classList.remove("hidden"); 
              $("wlActiveArea").classList.add("flex"); 
          }
          return; 
      }
      
      const w = watchlists.find(x => x.id === activeWatchlistId); if (!w) return;

      if($("wlEmptyState")) $("wlEmptyState").classList.add("hidden"); 
      if($("wlActiveArea")) {
          $("wlActiveArea").classList.remove("hidden"); 
          $("wlActiveArea").classList.add("flex"); 
      }
      if($("wlActiveTitle")) $("wlActiveTitle").textContent = w.name;
      
      if (w.locked) {
          $("wlRenameBtn").classList.add("hidden");
          $("wlDeleteBtn").classList.add("hidden");
          $("wlAddControls").classList.add("hidden");
      } else {
          $("wlRenameBtn").classList.remove("hidden");
          $("wlDeleteBtn").classList.remove("hidden");
          $("wlAddControls").classList.remove("hidden");
      }
      
      const tbody = $("wlTableBody");
      if(!tbody) return;
      
      if (!w.symbols.length) { tbody.innerHTML = "<tr><td colspan='4' class='text-center p-8 md:p-12 text-gray-400 dark:text-gray-500 font-medium text-[10px] md:text-xs uppercase tracking-wide bg-white/30 dark:bg-black/30'>Watchlist is empty. Add a symbol above.</td></tr>"; return; }

      tbody.innerHTML = w.symbols.map(sym => {
        return `<tr class="hover:bg-gray-100 dark:hover:bg-white/5 transition-colors group border-b border-gray-200 dark:border-white/10 last:border-0">
            <td class="py-3 px-4 cursor-pointer" onclick="selectWatchlistSymbol('${sym}')" title="Analyze ${sym}">
                <div class="font-bold text-sm text-gray-900 dark:text-gray-100 group-hover:text-cyber-red dark:group-hover:text-cyber-red transition-colors" id="wl-name-${sym}">${sym} <i class="ph-bold ph-arrow-up-right text-[10px] opacity-0 group-hover:opacity-100 transition-opacity"></i></div>
                <div class="text-[11px] font-semibold tracking-wider text-gray-500 mt-0.5">${sym}</div>
            </td>
            <td class="py-3 px-4 font-semibold text-gray-500" id="wl-price-${sym}"><i class="ph-bold ph-spinner-gap animate-spin inline-block"></i></td>
            <td class="py-3 px-4 font-semibold text-gray-500" id="wl-change-${sym}">--</td>
            <td class="text-right py-3 px-4">${w.locked ? '' : `<button onclick="removeWlSymbol('${sym}')" class="text-gray-400 hover:text-cyber-red transition-colors p-1" title="Remove Symbol"><i class="ph-bold ph-trash"></i></button>`}</td>
          </tr>`;
      }).join('');

      const prices = await fetchWatchlistPrices(w.symbols);
      
      w.symbols.forEach(sym => {
          const nCell = $(`wl-name-${sym}`);
          const pCell = $(`wl-price-${sym}`);
          const cCell = $(`wl-change-${sym}`);
          if (!pCell || !cCell) return;
          
          const data = prices[sym];
          if (data && nCell && data.name) {
              nCell.innerHTML = `${data.name} <i class="ph-bold ph-arrow-up-right text-[10px] opacity-0 group-hover:opacity-100 transition-opacity"></i>`;
          }
          
          if (data && (data.latestTrade || data.dailyBar) && data.prevDailyBar) {
              const price = data.latestTrade?.p || data.dailyBar?.c || 0;
              const prev = data.prevDailyBar?.c || price;
              const change = price - prev;
              const changePct = prev !== 0 ? (change / prev) * 100 : 0;
              
              const isUp = change >= 0;
              const color = isUp ? 'text-green-600 dark:text-cyber-green' : 'text-red-600 dark:text-cyber-red';
              const sign = isUp ? '+' : '';
              
              pCell.innerHTML = `<span class="text-gray-900 dark:text-gray-100 tabular-nums font-medium">$${price.toFixed(2)}</span>`;
              cCell.innerHTML = `
                <div class="${color} tabular-nums font-medium">${sign}${change.toFixed(2)}</div>
                <div class="${color} tabular-nums text-xs opacity-80">(${sign}${changePct.toFixed(2)}%)</div>
              `;
          } else {
              pCell.innerHTML = `<span class="text-gray-500 text-[10px] uppercase font-medium">N/A</span>`;
              cCell.innerHTML = `<span class="text-gray-500 font-medium">--</span>`;
          }
      });
    }

    $("openWatchlistBtn")?.addEventListener("click", () => {
      const ov = $("watchlistOverlay");
      if(ov) {
        ov.classList.remove("hidden");
        ov.classList.add("flex");
        void ov.offsetWidth; 
        ov.classList.remove("opacity-0", "scale-95");
        updateWlSidebar();
        renderWatchlist();
      }
    });

    $("closeWatchlistBtn")?.addEventListener("click", () => {
      const ov = $("watchlistOverlay");
      if(ov) {
        ov.classList.add("opacity-0", "scale-95");
        setTimeout(() => {
          ov.classList.add("hidden");
          ov.classList.remove("flex");
        }, 300);
      }
    });

    window.selectWatchlistSymbol = (sym) => {
        const hBtn = $("closeHeatmapBtn");
        if(hBtn) hBtn.click();
        const btn = $("closeWatchlistBtn");
        if(btn) btn.click();
        setTimeout(() => {
            selectSuggestion(sym);
        }, 350);
    };

    $("wlHeatmapBtn")?.addEventListener("click", () => {
        renderWatchlistHeatmap();
    });

    $("closeHeatmapBtn")?.addEventListener("click", () => {
      const modal = $("heatmapModal");
      if(modal) {
        modal.classList.add("opacity-0", "scale-95");
        setTimeout(() => {
          modal.classList.add("hidden");
          modal.classList.remove("flex");
        }, 300);
      }
    });

    async function renderWatchlistHeatmap() {
      const w = watchlists.find(x => x.id === activeWatchlistId); 
      if (!w || !w.symbols.length) return;
      
      const modal = $("heatmapModal");
      if (modal) {
          modal.classList.remove("hidden");
          modal.classList.add("flex");
          void modal.offsetWidth; 
          modal.classList.remove("opacity-0", "scale-95");
          if($("heatmapModalTitle")) $("heatmapModalTitle").innerHTML = `<i class="ph-fill ph-squares-four"></i> ${w.name} Heatmap`;
      }
      
      const container = $("heatmapContainer");
      if (!container) return;
      container.innerHTML = `<div class="w-full h-64 flex items-center justify-center text-cyber-blue"><i class="ph-bold ph-spinner-gap animate-spin text-4xl"></i></div>`;
      
      const prices = await fetchWatchlistPrices(w.symbols);
      
      let blocksData = [];
      let totalAbsChange = 0;
      
      w.symbols.forEach(sym => {
          const data = prices[sym];
          if (data && (data.latestTrade || data.dailyBar) && data.prevDailyBar) {
              const price = data.latestTrade?.p || data.dailyBar?.c || 0;
              const prev = data.prevDailyBar?.c || price;
              const change = price - prev;
              const changePct = prev !== 0 ? (change / prev) * 100 : 0;
              
              totalAbsChange += Math.abs(changePct);
              
              blocksData.push({
                  sym,
                  changePct,
                  price,
                  marketCap: data.marketCap || 1
              });
          }
      });
      
      if (blocksData.length === 0) {
          container.innerHTML = `<div class="w-full text-center p-12 text-gray-400 font-medium">No valid market data available for heatmap.</div>`;
          return;
      }
      
      const rect = container.getBoundingClientRect();
      const containerRatio = rect.width / (rect.height || 1);
      
      // Calculate sizes based on market cap
      blocksData = blocksData.map(b => ({
          ...b,
          value: Math.max(b.marketCap, 1) // Size proportional to Market Cap
      }));
      
      // Sort by VALUE (market cap) descending, this is REQUIRED for Treemap packing algorithms to work!
      blocksData.sort((a, b) => b.value - a.value);
      
      function binaryTreemap(items, x, y, w, h) {
          if (items.length === 0) return [];
          if (items.length === 1) {
              return [{ ...items[0], x, y, w, h }];
          }
          
          let totalValue = items.reduce((sum, item) => sum + item.value, 0);
          let halfValue = totalValue / 2;
          let currentSum = 0;
          let splitIndex = 1;
          
          for (let i = 0; i < items.length - 1; i++) {
              currentSum += items[i].value;
              if (currentSum >= halfValue) {
                  if (i > 0 && Math.abs(currentSum - items[i].value - halfValue) < Math.abs(currentSum - halfValue)) {
                      splitIndex = i;
                  } else {
                      splitIndex = i + 1;
                  }
                  break;
              }
          }
          
          if (splitIndex === 0 || splitIndex === items.length) {
              splitIndex = Math.floor(items.length / 2);
          }
          
          let leftItems = items.slice(0, splitIndex);
          let rightItems = items.slice(splitIndex);
          
          let leftValue = leftItems.reduce((sum, item) => sum + item.value, 0);
          let rightValue = rightItems.reduce((sum, item) => sum + item.value, 0);
          let ratio = leftValue / (leftValue + rightValue);
          
          let physicalW = w * containerRatio;
          let physicalH = h;
          
          if (physicalW > physicalH) {
              let leftW = w * ratio;
              return [
                  ...binaryTreemap(leftItems, x, y, leftW, h),
                  ...binaryTreemap(rightItems, x + leftW, y, w - leftW, h)
              ];
          } else {
              let topH = h * ratio;
              return [
                  ...binaryTreemap(leftItems, x, y, w, topH),
                  ...binaryTreemap(rightItems, x, y + topH, w, h - topH)
              ];
          }
      }
      
      const layoutData = binaryTreemap(blocksData, 0, 0, 100, 100);
      
      const html = layoutData.map(b => {
          const isUp = b.changePct >= 0;
          const pctVal = b.changePct;
          
          let bgColor = '';
          let textColor = 'white';
          
          // Finviz exact color scale
          if (pctVal >= 3) { bgColor = '#00FF00'; textColor = 'black'; }
          else if (pctVal >= 2) { bgColor = '#30cc5a'; textColor = 'black'; }
          else if (pctVal >= 1) { bgColor = '#2f9e4f'; }
          else if (pctVal > 0) { bgColor = '#35764e'; }
          else if (pctVal === 0) { bgColor = '#414554'; }
          else if (pctVal > -1) { bgColor = '#8b444e'; }
          else if (pctVal > -2) { bgColor = '#bf4045'; }
          else if (pctVal > -3) { bgColor = '#f63538'; }
          else { bgColor = '#ff0000'; textColor = 'white'; }
          
          // Use 1px inset border by slightly adjusting width/height or using border properties
          const flatStyle = `
              position: absolute;
              left: ${b.x}%;
              top: ${b.y}%;
              width: ${b.w}%;
              height: ${b.h}%;
              background-color: ${bgColor};
              border: 1px solid #111;
          `;
          
          // Ensure extremely small blocks don't overflow text
          const hideText = (b.w < 3 || b.h < 5);
          
          return `<div class="flex flex-col items-center justify-center p-0.5 cursor-pointer transition-colors hover:brightness-110 overflow-hidden" 
                       style="${flatStyle}" 
                       onclick="selectWatchlistSymbol('${b.sym}')" title="${b.sym}: $${b.price.toFixed(2)} (${isUp ? '+' : ''}${b.changePct.toFixed(2)}%)">
                       
                       ${!hideText ? `
                       <span class="font-bold text-xs md:text-sm lg:text-base truncate w-full text-center" style="color: ${textColor}">${b.sym}</span>
                       <span class="text-[9px] md:text-xs font-medium whitespace-nowrap" style="color: ${textColor}">${isUp ? '+' : ''}${b.changePct.toFixed(2)}%</span>
                       ` : ''}
                  </div>`;
      }).join('');
      
      container.innerHTML = html;
    }

    async function callGeminiJSON(prompt, systemInstruction) {
      const apiUrl = `/v1beta/models/gemini-3-flash-preview:generateContent`;
      const payload = {
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        systemInstruction: { parts: [{ text: systemInstruction }] },
        generationConfig: {
          responseMimeType: "application/json",
          responseSchema: {
            type: "OBJECT",
            properties: {
              summary: { type: "STRING" },
              metrics: { type: "ARRAY", items: { type: "OBJECT", properties: { name: { type: "STRING" }, value: { type: "NUMBER" }, unit: { type: "STRING" } } } },
              kpi_segments: { type: "ARRAY", items: { type: "OBJECT", properties: { name: { type: "STRING" }, value: { type: "NUMBER" } } } },
              geo_breakdown: { type: "ARRAY", items: { type: "OBJECT", properties: { name: { type: "STRING" }, value: { type: "NUMBER" } } } }
            },
            required: ["summary", "metrics", "kpi_segments", "geo_breakdown"]
          }
        }
      };

      for (let attempt = 0; attempt < 3; attempt++) {
        try {
          const res = await proxyFetch('gemini', apiUrl, { method: 'POST', body: payload });
          const result = await res.json();
          if (result.candidates?.[0]?.content?.parts?.[0]?.text) {
            return JSON.parse(result.candidates[0].content.parts[0].text);
          }
        } catch (e) { await new Promise(r => setTimeout(r, Math.pow(2, attempt) * 1000)); }
      }
      return null;
    }

    function cleanup3DPie(containerId) {
      const container = $(containerId);
      if(!container) return;
      if(container._cleanupObserver) container._cleanupObserver();
      if(container._rafId) cancelAnimationFrame(container._rafId);
      if(container._renderer) {
          container._renderer.dispose();
          container._renderer.forceContextLoss();
      }
      if(container._controls) {
          container._controls.dispose();
      }
      container.innerHTML = "";
    }

    function createModern3DPieChart(containerId, data, type = 'kpi') {
        const container = document.getElementById(containerId);
        if (!container || typeof THREE === 'undefined' || !data || data.length === 0) return;
        
        cleanup3DPie(containerId);

        data = [...data].filter(d => d.value > 0).sort((a, b) => b.value - a.value);

        const scene = new THREE.Scene();
        const camera = new THREE.PerspectiveCamera(40, container.clientWidth / container.clientHeight, 0.1, 1000);
        camera.position.set(0, 10, 15);

        const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
        renderer.setSize(container.clientWidth, container.clientHeight);
        renderer.setPixelRatio(window.devicePixelRatio);
        container.appendChild(renderer.domElement);
        
        const controls = new THREE.OrbitControls(camera, renderer.domElement);
        controls.enableDamping = true;
        controls.dampingFactor = 0.05;
        controls.enableZoom = false;
        controls.minAzimuthAngle = -Math.PI / 8;
        controls.maxAzimuthAngle = Math.PI / 8;
        controls.minPolarAngle = Math.PI / 4;
        controls.maxPolarAngle = Math.PI / 2.2;

        const ambientLight = new THREE.AmbientLight(0xffffff, 0.6);
        scene.add(ambientLight);
        
        const dirLight = new THREE.DirectionalLight(0xffffff, 1.0);
        dirLight.position.set(5, 10, 7);
        scene.add(dirLight);

        const backLight = new THREE.PointLight(0xffffff, 1.5, 30);
        backLight.position.set(0, -5, -10);
        scene.add(backLight);

        const group = new THREE.Group();
        const depth = 1.0; 
        const outerRadius = 2.8;
        const colors = [0xff4444, 0xffa400, 0x00ccff, 0x22ee88, 0xbb33ff, 0xff0088];
        
        let total = data.reduce((sum, d) => sum + d.value, 0);
        let startAngle = 0;
        
        const labelsContainer = document.createElement('div');
        labelsContainer.style.position = 'absolute';
        labelsContainer.style.inset = '0';
        labelsContainer.style.pointerEvents = 'none';
        container.appendChild(labelsContainer);
        
        const sliceData = [];

        data.forEach((item, i) => {
            const sliceAngle = (item.value / total) * Math.PI * 2;
            const colorHex = colors[i % colors.length];

            const shape = new THREE.Shape();
            shape.moveTo(0, 0);
            shape.arc(0, 0, outerRadius, startAngle, startAngle + sliceAngle, false);
            shape.lineTo(0, 0);

            const extrudeSettings = { depth: depth, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.03, bevelSegments: 3, curveSegments: window.innerWidth < 640 ? 24 : 48 };
            const geometry = new THREE.ExtrudeGeometry(shape, extrudeSettings);
            geometry.translate(0, 0, -depth / 2);
            
            const material = new THREE.MeshPhysicalMaterial({ color: colorHex, metalness: 0.3, roughness: 0.1, transmission: 0.85, ior: 1.5, thickness: 2.0, clearcoat: 1.0, clearcoatRoughness: 0.05, transparent: true, opacity: 0.95 });
            const mesh = new THREE.Mesh(geometry, material);
            
            const midAngle = startAngle + sliceAngle / 2;
            const explodeDist = 0.1; 
            mesh.position.x += Math.cos(midAngle) * explodeDist;
            mesh.position.y += Math.sin(midAngle) * explodeDist;
            group.add(mesh);

            const isRight = Math.cos(midAngle) > 0;
            const p1 = new THREE.Vector3(Math.cos(midAngle) * outerRadius, Math.sin(midAngle) * outerRadius, depth/2);
            const p2 = new THREE.Vector3(Math.cos(midAngle) * (outerRadius + 0.6), Math.sin(midAngle) * (outerRadius + 0.6), depth/2);
            const lineExt = window.innerWidth < 640 ? 0.4 : 0.8;
            const p3 = new THREE.Vector3(p2.x + (isRight ? lineExt : -lineExt), p2.y, depth/2);

            p1.add(mesh.position);
            p2.add(mesh.position);
            p3.add(mesh.position);
            
            sliceData.push({ item, midAngle, isRight, p1, p2, p3, color: colorHex, mesh });
            startAngle += sliceAngle;
        });

        ['right', 'left'].forEach(side => {
            const sideSlices = sliceData.filter(s => (side === 'right' ? s.isRight : !s.isRight));
            sideSlices.sort((a,b) => b.p3.y - a.p3.y);
            for(let i = 1; i < sideSlices.length; i++) {
                const prev = sideSlices[i-1];
                const curr = sideSlices[i];
                const minDist = window.innerWidth < 640 ? 1.0 : 1.6;
                if (prev.p3.y - curr.p3.y < minDist) {
                    curr.p3.y = prev.p3.y - minDist;
                    curr.p2.y = curr.p3.y;
                }
            }
        });

        const isMobile = window.innerWidth < 640;

        sliceData.forEach(s => {
            const lineMat = new THREE.LineBasicMaterial({ color: s.color, linewidth: 2 });
            const lineGeo = new THREE.BufferGeometry().setFromPoints([s.p1, s.p2, s.p3]);
            const line = new THREE.Line(lineGeo, lineMat);
            group.add(line);

            const el = document.createElement('div');
            el.className = 'absolute flex items-center gap-1 md:gap-2 pointer-events-none transition-opacity duration-75 z-10 bg-white/80 dark:bg-black/60 md:bg-transparent backdrop-blur-sm md:backdrop-blur-none p-1 md:p-0 rounded';
            el.style.transform = `translate(${s.isRight ? '5px' : 'calc(-100% - 5px)'}, -50%)`;
            if(!s.isRight) el.style.flexDirection = 'row-reverse';
            
            const colorStr = '#' + s.color.toString(16).padStart(6, '0');
            const pctText = ((s.item.value / total) * 100).toFixed(1) + '%';
            
            el.innerHTML = `
                <span class="text-[9px] md:text-[11px] font-bold text-gray-800 dark:text-gray-200 uppercase leading-none tracking-wider whitespace-nowrap">
                    ${s.item.name}
                </span>
                <span class="text-sm md:text-xl font-black leading-none drop-shadow-md" style="color: ${colorStr}; font-family: 'Inter', sans-serif;">
                    ${pctText}
                </span>
            `;
            labelsContainer.appendChild(el);
            s.el = el;
        });
        
        group.rotation.x = -Math.PI / 4;
        if(isMobile) group.scale.set(0.8, 0.8, 0.8);
        scene.add(group);

        let rafId;
        let isAnimating = false;
        const animate = function () {
            if (!isAnimating) return;
            rafId = requestAnimationFrame(animate);
            controls.update();
            sliceData.forEach(s => {
                const worldPos = s.p3.clone();
                worldPos.applyMatrix4(group.matrixWorld);
                worldPos.project(camera);
                const x = (worldPos.x * .5 + .5) * container.clientWidth;
                const y = (worldPos.y * -.5 + .5) * container.clientHeight;
                s.el.style.left = `${x}px`;
                s.el.style.top = `${y}px`;
            });
            renderer.render(scene, camera);
        };
        
        const intersectionObserver = new IntersectionObserver((entries) => {
            entries.forEach(entry => {
                if (entry.isIntersecting) {
                    if (!isAnimating) {
                        isAnimating = true;
                        animate();
                    }
                } else {
                    isAnimating = false;
                    if(rafId) cancelAnimationFrame(rafId);
                }
            });
        }, { threshold: 0.1 });
        
        intersectionObserver.observe(container);
        
        container._rafId = rafId;
        container._cleanupObserver = () => {
            isAnimating = false;
            intersectionObserver.disconnect();
        };
        container._renderer = renderer;
        container._controls = controls;

        const resizeObserver = new ResizeObserver(() => {
            if(!container || !renderer || !camera) return;
            const width = container.clientWidth;
            const height = container.clientHeight;
            if(width === 0 || height === 0) return;
            renderer.setSize(width, height);
            camera.aspect = width / height;
            camera.updateProjectionMatrix();
            if(width < 640 && !isMobile) group.scale.set(0.8, 0.8, 0.8);
            else if (width >= 640 && isMobile) group.scale.set(1, 1, 1);
        });
        resizeObserver.observe(container);
        container._ro = resizeObserver;
    }

    window.analyzeFiling = async (formType, date) => {
      const contentArea = document.getElementById("aiAnalysisContent");
      if (!contentArea) return;
      
      cleanup3DPie("kpiPieContainer");
      cleanup3DPie("geoPieContainer");
      
      contentArea.innerHTML = `
        <div class="flex flex-col items-center justify-center text-center gap-3 md:gap-4 py-16 md:py-24">
          <i class="ph-bold ph-spinner-gap text-3xl md:text-4xl text-cyber-red animate-spin"></i>
          <p class="text-xs md:text-sm font-bold text-cyber-blue uppercase tracking-widest animate-pulse">AI extracting insights & building 3D models...</p>
        </div>
      `;

      const prompt = `Analyze the company ${currentSymbol}'s financial performance for the period ending around ${date} based on their ${formType} filing context. Provide a 1-2 paragraph summary of the key highlights, extract 4-5 key numerical metrics. Also, extract or highly estimate the exact Revenue/KPI breakdown by operating segment (e.g., Data Center vs Gaming, or Services vs Hardware) and the Geographical Revenue Breakdown based on your intrinsic knowledge base for this exact reporting period. Keep the number of segments strictly under 5 for visual clarity. Provide strictly structured data for all.`;
      const sysInst = "You are a professional financial AI assistant. Extract exact metrics and breakdowns. If exact breakdowns (segments or geographical) are not explicitly in the context, make highly educated estimations based on your knowledge base for this company to ensure the schema is strictly populated with realistic data.";

      const result = await callGeminiJSON(prompt, sysInst);

      if (!result) {
        contentArea.innerHTML = `<div class="text-xs md:text-sm text-cyber-red font-bold">Failed to analyze filing. Please verify API key and try again.</div>`;
        return;
      }

      contentArea.innerHTML = `
        <div class="flex flex-col gap-4 md:gap-6 w-full h-full text-left overflow-y-auto pr-2">
          <div>
            <h4 class="text-[10px] md:text-xs font-bold text-gray-500 uppercase tracking-widest mb-2 border-b border-gray-200 dark:border-white/10 pb-2">AI Summary Insight</h4>
            <p class="text-xs md:text-sm text-gray-700 dark:text-gray-300 leading-relaxed">${result.summary}</p>
          </div>
          
          <div class="grid grid-cols-1 md:grid-cols-2 gap-4 md:gap-6 mt-1 md:mt-2">
            <div>
              <h4 class="text-[10px] md:text-xs font-bold text-gray-500 uppercase tracking-widest mb-2 md:mb-3 border-b border-gray-200 dark:border-white/10 pb-2">Extracted Metrics</h4>
              <div class="overflow-x-auto hide-scroll-x">
                  <table class="w-full text-xs md:text-sm text-left min-w-[200px]">
                    <tbody>
                      ${result.metrics.map(m => `
                        <tr class="border-b border-gray-100 dark:border-white/5 last:border-0">
                          <td class="py-2 font-medium text-gray-800 dark:text-gray-200 whitespace-nowrap">${m.name}</td>
                          <td class="py-2 text-right font-bold tabular-nums text-cyber-blue whitespace-nowrap">${m.value.toLocaleString()} <span class="text-[9px] md:text-[10px] text-gray-500 font-normal">${m.unit}</span></td>
                        </tr>
                      `).join('')}
                    </tbody>
                  </table>
              </div>
            </div>
            <div class="flex flex-col min-h-[180px] md:min-h-[200px]">
              <h4 class="text-[10px] md:text-xs font-bold text-gray-500 uppercase tracking-widest mb-2 border-b border-gray-200 dark:border-white/10 pb-2">Visual Mapping</h4>
              <div class="relative flex-1 w-full"><canvas id="aiAnalysisChart"></canvas></div>
            </div>
          </div>

          <div class="flex flex-col gap-8 md:gap-12 w-full mt-4 md:mt-8 pb-8 md:pb-12">
            <div class="flex flex-col gap-3 md:gap-4 overflow-visible relative min-h-[300px] md:min-h-[400px]">
                 <h4 class="text-[10px] md:text-xs font-bold text-gray-500 uppercase tracking-widest text-center relative z-20">KPI Segments Breakdown</h4>
                 <div class="absolute inset-0 cursor-grab active:cursor-grabbing z-10" id="kpiPieContainer"></div>
            </div>
            <div class="flex flex-col gap-3 md:gap-4 overflow-visible relative min-h-[300px] md:min-h-[400px]">
                 <h4 class="text-[10px] md:text-xs font-bold text-gray-500 uppercase tracking-widest text-center relative z-20">Geographical Distribution</h4>
                 <div class="absolute inset-0 cursor-grab active:cursor-grabbing z-10" id="geoPieContainer"></div>
            </div>
          </div>
        </div>
      `;

      const ctx = document.getElementById("aiAnalysisChart")?.getContext("2d");
      if (ctx) {
          if (aiAnalysisChartInstance) aiAnalysisChartInstance.destroy();
          Chart.defaults.font.family = "'Inter', sans-serif";
          Chart.defaults.color = getTextColor();
          aiAnalysisChartInstance = new Chart(ctx, {
            type: 'bar',
            data: {
              labels: result.metrics.map(m => m.name),
              datasets: [{ label: 'Metric Value', data: result.metrics.map(m => m.value), backgroundColor: 'rgba(255, 45, 45, 0.2)', borderColor: '#ff2d2d', borderWidth: 1, borderRadius: 4 }]
            },
            options: {
              responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } },
              scales: { y: { grid: { color: getGridColor() }, ticks: { color: getTextColor() } }, x: { grid: { display: false }, ticks: { color: getTextColor(), maxTicksLimit: window.innerWidth < 640 ? 3 : 5 } } }
            }
          });
      }
      
      setTimeout(() => {
          createModern3DPieChart("kpiPieContainer", result.kpi_segments, "kpi");
          createModern3DPieChart("geoPieContainer", result.geo_breakdown, "geo");
      }, 100);
    };

    $("earningsCalendarBtn")?.addEventListener("click", async () => {
      if (!currentSymbol) {
         setStatus("Search a ticker first.", "error");
         return;
      }
      openCalendarModal();
      await loadCalendarData(currentSymbol);
    });

    function openCalendarModal() {
      const modal = $("calendarModal");
      const box = $("calendarModalBox");
      if(!modal) return;
      $("calendarModalTitle").innerHTML = `<i class="ph-fill ph-calendar text-cyber-blue"></i> ${currentSymbol} - Earnings & EPS`;
      $("calendarModalContent").innerHTML = `<div class="flex h-full items-center justify-center"><i class="ph-bold ph-spinner-gap text-4xl text-cyber-blue animate-spin"></i></div>`;
      modal.classList.remove("hidden");
      modal.classList.add("flex");
      setTimeout(() => {
        modal.classList.remove("opacity-0");
        box.classList.remove("scale-95");
      }, 10);
    }

    $("calendarModalClose")?.addEventListener("click", () => {
      const modal = $("calendarModal");
      const box = $("calendarModalBox");
      if(!modal) return;
      modal.classList.add("opacity-0");
      box.classList.add("scale-95");
      setTimeout(() => {
        modal.classList.add("hidden");
        modal.classList.remove("flex");
      }, 200);
    });

    async function loadCalendarData(sym) {
      const container = $("calendarModalContent");
      if (!container) return;
      
      try {

        const promises = [];
        
        if (!apiCache[sym].calendar) {
          const today = new Date();
          const fromDate = new Date(today.getFullYear() - 1, today.getMonth(), today.getDate()).toISOString().split('T')[0];
          const toDate = new Date(today.getFullYear(), today.getMonth() + 6, today.getDate()).toISOString().split('T')[0];
          
          promises.push(proxyFetch('finnhub', `/calendar/earnings?from=${fromDate}&to=${toDate}&symbol=${sym}`).then(r=>r.json()).then(d => {
             if (d && d.earningsCalendar) apiCache[sym].calendar = d.earningsCalendar;
          }).catch(e => console.error(e)));
        }
        
        if (!apiCache[sym].epsSurprise) {
          promises.push(proxyFetch('finnhub', `/stock/earnings?symbol=${sym}&limit=5`).then(r=>r.json()).then(d => {
             if (Array.isArray(d)) apiCache[sym].epsSurprise = d.filter(x => x.estimate !== null && x.actual !== null).reverse();
          }).catch(e => console.error(e)));
        }
        
        if (promises.length > 0) {
            await Promise.all(promises);
        }

        const epsData = apiCache[sym].epsSurprise || [];
        const calData = apiCache[sym].calendar || [];

        let html = '';

        if (epsData && epsData.length > 0) {
          html += `<div class="mb-4 md:mb-6"><h4 class="text-xs md:text-sm font-bold text-gray-500 uppercase tracking-widest mb-3"><i class="ph-bold ph-trend-up text-cyber-blue"></i> Historical EPS Surprises</h4>`;
          html += `<div class="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">`;
          
          const sortedEps = [...epsData].reverse();
          
          sortedEps.forEach(item => {
              const isBeat = item.actual >= item.estimate;
              const surprisePct = item.surprisePercent !== undefined && item.surprisePercent !== null ? item.surprisePercent : (item.estimate === 0 ? 0 : ((item.actual - item.estimate) / Math.abs(item.estimate)) * 100);
              const badgeClass = isBeat ? 'text-green-700 dark:text-cyber-green bg-green-100 dark:bg-cyber-green/10 border-green-300 dark:border-cyber-green/30' : 'text-red-700 dark:text-cyber-red bg-red-100 dark:bg-cyber-red/10 border-red-300 dark:border-cyber-red/30';
              const badgeText = isBeat ? `Beat: +${surprisePct.toFixed(1)}%` : `Missed: ${surprisePct.toFixed(1)}%`;
              
              const today = new Date();
              today.setHours(0, 0, 0, 0);
              const [y, m, d] = item.period.split('-');
              const itemDate = new Date(y, m - 1, d);
              const diffDays = Math.round((itemDate - today) / (1000 * 60 * 60 * 24));
              
              let daysLabel = "";
              if (diffDays === 0) {
                  daysLabel = "Today";
              } else if (diffDays > 0) {
                  daysLabel = `In ${diffDays} Day${diffDays > 1 ? 's' : ''}`;
              } else {
                  const absDays = Math.abs(diffDays);
                  daysLabel = `${absDays} Day${absDays > 1 ? 's' : ''} Ago`;
              }
              
              html += `
                <div class="bg-white/30 dark:bg-black/30 border border-gray-200 dark:border-white/10 rounded-xl p-4 flex flex-col gap-3 hover:border-cyber-blue/50 transition-colors shadow-sm">
                   <div class="flex justify-between items-center border-b border-gray-200 dark:border-white/5 pb-2">
                      <div class="flex flex-wrap items-center gap-2">
                         <span class="text-xs md:text-sm font-bold text-gray-800 dark:text-gray-200">${item.period}</span>
                         <span class="text-[9px] md:text-[10px] font-bold px-1.5 py-0.5 rounded border text-gray-500 bg-gray-500/10 border-gray-500/30">${daysLabel}</span>
                      </div>
                      <span class="text-[9px] md:text-[10px] font-bold px-2 py-0.5 rounded border ${badgeClass} shrink-0">${badgeText}</span>
                   </div>
                   <div class="grid grid-cols-2 gap-4">
                      <div class="flex flex-col gap-1">
                         <span class="text-[9px] md:text-[10px] text-gray-500 font-bold uppercase tracking-widest">Actual EPS</span>
                         <span class="text-sm md:text-base font-bold ${isBeat ? 'text-green-600 dark:text-cyber-green' : 'text-red-600 dark:text-cyber-red'}">${item.actual.toFixed(2)}</span>
                      </div>
                      <div class="flex flex-col gap-1">
                         <span class="text-[9px] md:text-[10px] text-gray-500 font-bold uppercase tracking-widest">Estimate</span>
                         <span class="text-sm md:text-base font-bold text-gray-500">${item.estimate.toFixed(2)}</span>
                      </div>
                   </div>
                </div>
              `;
          });
          html += `</div></div>`;
        }

        html += `<div class="mb-4 md:mb-6"><h4 class="text-xs md:text-sm font-bold text-gray-500 uppercase tracking-widest mb-3"><i class="ph-bold ph-calendar-blank text-amber-500"></i> Earnings Events</h4>`;

        if (!calData || calData.length === 0) {
          html += `<div class="text-xs md:text-sm text-gray-500 font-bold uppercase tracking-wide flex items-center justify-center py-8 bg-white/30 dark:bg-black/30 rounded-xl border border-gray-200 dark:border-white/10">No earnings calendar data found.</div></div>`;
        } else {
          const today = new Date();
          today.setHours(0, 0, 0, 0);

          const upcoming = [];
          const past = [];

          calData.forEach(item => {
              const [y, m, d] = item.date.split('-');
              const itemDate = new Date(y, m - 1, d);
              
              const diffDays = Math.round((itemDate - today) / (1000 * 60 * 60 * 24));
              item._diffDays = diffDays;
              
              if (diffDays >= 0) upcoming.push(item);
              else past.push(item);
          });

          upcoming.sort((a, b) => new Date(a.date) - new Date(b.date));
          past.sort((a, b) => new Date(b.date) - new Date(a.date));

          const sorted = [...upcoming, ...past];

          html += `<div class="grid grid-cols-1 md:grid-cols-2 gap-4">`;
          
          sorted.forEach(item => {
            let timingIcon = 'ph-clock';
            let timingText = 'Unknown Time';
            if (item.hour === 'bmo') { timingIcon = 'ph-sun text-amber-500'; timingText = 'Before Open'; }
            else if (item.hour === 'amc') { timingIcon = 'ph-moon text-cyber-blue'; timingText = 'After Close'; }
            else if (item.hour === 'dmh') { timingIcon = 'ph-chart-line-up text-cyber-green'; timingText = 'During Hours'; }

            let daysLabel = "";
            let daysColor = "";
            if (item._diffDays === 0) {
                daysLabel = "Today";
                daysColor = "text-cyber-blue bg-cyber-blue/10 border-cyber-blue/30";
            } else if (item._diffDays > 0) {
                daysLabel = `In ${item._diffDays} Day${item._diffDays > 1 ? 's' : ''}`;
                daysColor = "text-amber-500 bg-amber-500/10 border-amber-500/30";
            } else {
                const absDays = Math.abs(item._diffDays);
                daysLabel = `${absDays} Day${absDays > 1 ? 's' : ''} Ago`;
                daysColor = "text-gray-500 bg-gray-500/10 border-gray-500/30";
            }

            const epsAct = item.epsActual !== null ? item.epsActual.toFixed(2) : '--';
            const epsEst = item.epsEstimate !== null ? item.epsEstimate.toFixed(2) : '--';
            
            let epsColor = 'text-gray-500';
            if (item.epsActual !== null && item.epsEstimate !== null) {
               epsColor = item.epsActual >= item.epsEstimate ? 'text-green-600 dark:text-cyber-green' : 'text-red-600 dark:text-cyber-red';
            }

            const revAct = item.revenueActual !== null ? fmt(item.revenueActual) : '--';
            const revEst = item.revenueEstimate !== null ? fmt(item.revenueEstimate) : '--';
            
            let revColor = 'text-gray-500';
            if (item.revenueActual !== null && item.revenueEstimate !== null) {
               revColor = item.revenueActual >= item.revenueEstimate ? 'text-green-600 dark:text-cyber-green' : 'text-red-600 dark:text-cyber-red';
            }
            
            let eventBadge = '';
            if (item.epsActual !== null && item.epsEstimate !== null) {
                const pct = item.epsEstimate === 0 ? 0 : ((item.epsActual - item.epsEstimate) / Math.abs(item.epsEstimate)) * 100;
                const isBeat = item.epsActual >= item.epsEstimate;
                const bClass = isBeat ? 'text-green-700 dark:text-cyber-green bg-green-100 dark:bg-cyber-green/10 border-green-300 dark:border-cyber-green/30' : 'text-red-700 dark:text-cyber-red bg-red-100 dark:bg-cyber-red/10 border-red-300 dark:border-cyber-red/30';
                const bText = isBeat ? `Beat: +${pct.toFixed(1)}%` : `Missed: ${pct.toFixed(1)}%`;
                eventBadge = `<span class="text-[9px] md:text-[10px] font-bold px-2 py-0.5 rounded border ${bClass} ml-2 shrink-0">${bText}</span>`;
            }

            html += `
              <div class="bg-white/30 dark:bg-black/30 border border-gray-200 dark:border-white/10 rounded-xl p-4 flex flex-col gap-3 hover:border-cyber-blue/50 transition-colors shadow-sm">
                 <div class="flex justify-between items-center border-b border-gray-200 dark:border-white/5 pb-2">
                    <div class="flex flex-wrap items-center gap-2">
                       <div class="bg-white dark:bg-gray-800 text-gray-900 dark:text-white px-2 py-1 rounded-md text-[10px] md:text-xs font-bold shadow-sm border border-gray-200 dark:border-white/10">
                          Q${item.quarter} ${item.year}
                       </div>
                       <span class="text-xs md:text-sm font-bold text-gray-700 dark:text-gray-300">${item.date}</span>
                       <span class="text-[9px] md:text-[10px] font-bold px-2 py-0.5 rounded border ${daysColor}">${daysLabel}</span>
                    </div>
                    <div class="flex items-center gap-1 text-[10px] md:text-xs font-semibold text-gray-500 uppercase tracking-wide shrink-0">
                       <i class="ph-fill ${timingIcon} text-sm"></i> <span class="hidden sm:inline">${timingText}</span>
                       ${eventBadge}
                    </div>
                 </div>
                 <div class="grid grid-cols-2 gap-4">
                    <div class="flex flex-col gap-1">
                       <span class="text-[9px] md:text-[10px] text-gray-500 font-bold uppercase tracking-widest">EPS (Act vs Est)</span>
                       <div class="flex items-baseline gap-2">
                          <span class="text-sm md:text-base font-bold ${epsColor}">${epsAct}</span>
                          <span class="text-xs font-semibold text-gray-400">/ ${epsEst}</span>
                       </div>
                    </div>
                    <div class="flex flex-col gap-1">
                       <span class="text-[9px] md:text-[10px] text-gray-500 font-bold uppercase tracking-widest">Revenue (Act vs Est)</span>
                       <div class="flex items-baseline gap-2">
                          <span class="text-sm md:text-base font-bold ${revColor}">${revAct}</span>
                          <span class="text-xs font-semibold text-gray-400">/ ${revEst}</span>
                       </div>
                    </div>
                 </div>
              </div>
            `;
          });
          html += `</div></div>`;
        }
        
        container.innerHTML = html;
      } catch (err) {
        console.error(err);
        container.innerHTML = `<div class="text-center text-cyber-red font-medium p-8">Failed to load calendar data.</div>`;
      }
    }

    // INITIALIZATION CALLS
    syncNav(); 
    updateWlSidebar();

