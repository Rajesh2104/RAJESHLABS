// STRATEGY BUILDER ENGINE — 06b-strategy-builder.js

const SB = (() => {
    let legs = [];
    let payoffChart = null;
    let _modal = { type: "call", action: "buy" };
    let _editingIdx = -1;  // -1 = new leg; >=0 = editing existing
    const LOT_SIZE = 100;

    function legPayoff(leg, underlyingPrice) {
        const sign = leg.action === "buy" ? 1 : -1;
        if (leg.type === "stock") {
            // Stock leg: profit = (currentPrice - entryPrice) * shares * sign
            return sign * (underlyingPrice - leg.strike) * leg.qty;
        }
        const intrinsic = leg.type === "call" ? Math.max(0, underlyingPrice - leg.strike) : Math.max(0, leg.strike - underlyingPrice);
        return sign * (intrinsic - leg.premium) * LOT_SIZE * leg.qty;
    }
    function totalPayoff(price) { return legs.reduce((sum, l) => sum + legPayoff(l, price), 0); }

    function findBreakevens(prices, payoffs) {
        const bes = [];
        for (let i = 0; i < prices.length - 1; i++) {
            const p0 = payoffs[i], p1 = payoffs[i + 1];
            if ((p0 < 0 && p1 >= 0) || (p0 >= 0 && p1 < 0)) {
                bes.push(prices[i] + (-p0 / (p1 - p0)) * (prices[i + 1] - prices[i]));
            }
        }
        return bes;
    }

    function buildPriceRange() {
        const spot = (typeof apiCache !== "undefined" && currentSymbol && apiCache[currentSymbol] && apiCache[currentSymbol].profile && apiCache[currentSymbol].profile.q && apiCache[currentSymbol].profile.q.price) || 100;
        const lo = spot * 0.65, hi = spot * 1.35, steps = 400;
        const prices = [];
        for (let i = 0; i <= steps; i++) prices.push(lo + (i / steps) * (hi - lo));
        return { prices, spot };
    }

    function classifyStrategy() {
        if (legs.length === 0) return "—";
        if (legs.length === 1) {
            const l = legs[0];
            if (l.action === "buy"  && l.type === "call") return "Long Call";
            if (l.action === "sell" && l.type === "call") return "Short (Naked) Call";
            if (l.action === "buy"  && l.type === "put")  return "Long Put";
            if (l.action === "sell" && l.type === "put")  return "Short (Naked) Put";
        }
        if (legs.length === 2) {
            const types = legs.map(l => l.type), actions = legs.map(l => l.action);
            const strikes = legs.map(l => l.strike).sort((a,b) => a-b);
            if (types.every(t => t === "call") && actions.includes("buy") && actions.includes("sell")) {
                return legs.find(l => l.action === "buy").strike === strikes[0] ? "Bull Call Spread" : "Bear Call Spread";
            }
            if (types.every(t => t === "put") && actions.includes("buy") && actions.includes("sell")) {
                return legs.find(l => l.action === "buy").strike === strikes[1] ? "Bear Put Spread" : "Bull Put Spread";
            }
            if (types.includes("call") && types.includes("put")) {
                const c = legs.find(l => l.type === "call"), p = legs.find(l => l.type === "put");
                if (c.action === p.action) {
                    const same = Math.abs(c.strike - p.strike) < 0.01;
                    if (same) return c.action === "buy" ? "Long Straddle" : "Short Straddle";
                    return c.action === "buy" ? "Long Strangle" : "Short Strangle";
                }
                return c.strike > p.strike ? "Risk Reversal" : "Collar";
            }
        }
        if (legs.length === 3) return "Butterfly Spread";
        if (legs.length === 4) {
            const t = legs.map(l=>l.type);
            if (t.filter(x=>x==="call").length===2 && t.filter(x=>x==="put").length===2) return "Iron Condor";
        }
        // Stock-based strategies
        const hasStock = legs.some(l => l.type === "stock");
        if (hasStock) {
            const stockLegs  = legs.filter(l => l.type === "stock");
            const optionLegs = legs.filter(l => l.type !== "stock");
            if (stockLegs.length === 1 && stockLegs[0].action === "buy") {
                if (optionLegs.length === 1 && optionLegs[0].type === "call" && optionLegs[0].action === "sell") return "Covered Call";
                if (optionLegs.length === 1 && optionLegs[0].type === "put"  && optionLegs[0].action === "buy")  return "Protective Put (Married Put)";
                if (optionLegs.length === 2) {
                    const hasShortCall = optionLegs.some(l=>l.type==="call"&&l.action==="sell");
                    const hasLongPut   = optionLegs.some(l=>l.type==="put" &&l.action==="buy");
                    if (hasShortCall && hasLongPut) return "Collar";
                }
            }
            if (stockLegs.length === 1 && stockLegs[0].action === "sell") {
                if (optionLegs.length === 1 && optionLegs[0].type === "call" && optionLegs[0].action === "buy") return "Synthetic Long Put";
            }
            return "Stock + Options Strategy";
        }
        return "Custom (" + legs.length + " Legs)";
    }

    function drawChart() {
        const wrapper = document.getElementById("sbChartWrapper");
        const canvas  = document.getElementById("sbPayoffChart");
        if (!wrapper || !canvas) return;
        if (legs.length === 0) {
            wrapper.style.display = "none";
            if (payoffChart) { payoffChart.destroy(); payoffChart = null; }
            return;
        }
        wrapper.style.display = "block";
        const { prices, spot } = buildPriceRange();
        const rawPayoffs = prices.map(p => totalPayoff(p));
        const breakevens = findBreakevens(prices, rawPayoffs);

        // ── Insert exact zero-crossing points so profit/loss areas meet cleanly at 0
        const exactPrices  = [];
        const exactPayoffs = [];
        for (let i = 0; i < rawPayoffs.length; i++) {
            if (i > 0) {
                const p0 = rawPayoffs[i - 1], p1 = rawPayoffs[i];
                // crossing detected — interpolate the exact price where payoff = 0
                if ((p0 < 0 && p1 > 0) || (p0 > 0 && p1 < 0)) {
                    const t = -p0 / (p1 - p0);
                    exactPrices.push(prices[i - 1] + t * (prices[i] - prices[i - 1]));
                    exactPayoffs.push(0);
                }
            }
            exactPrices.push(prices[i]);
            exactPayoffs.push(rawPayoffs[i]);
        }

        const isDark    = document.documentElement.classList.contains("dark");
        const gridColor = isDark ? "rgba(255,255,255,0.06)" : "rgba(0,0,0,0.06)";
        const textColor = isDark ? "rgba(255,255,255,0.45)" : "rgba(0,0,0,0.45)";
        const annotations = {
            currentPrice: {
                type:"line", xMin:spot, xMax:spot, borderColor:"#00d4ff", borderWidth:1, borderDash:[6,4],
                label:{ content:"Now $"+spot.toFixed(2), display:true, position:"start", color:"#00d4ff", font:{size:10,weight:"bold"}, yAdjust:-10 }
            },
            zeroLine: { type:"line", yMin:0, yMax:0, borderColor:"rgba(156,163,175,0.4)", borderWidth:1 }
        };
        breakevens.forEach((be, i) => {
            annotations["be"+i] = {
                type:"line", xMin:be, xMax:be, borderColor:"#ffb800", borderWidth:1, borderDash:[4,4],
                label:{ content:"BE $"+be.toFixed(2), display:true, position:"end", color:"#ffb800", font:{size:9,weight:"bold"}, yAdjust:4 }
            };
        });
        if (breakevens.length >= 2) {
            const s = [...breakevens].sort((a,b)=>a-b);
            annotations.profitBand = { type:"box", xMin:s[0], xMax:s[s.length-1], backgroundColor:"rgba(46,227,126,0.08)", borderColor:"transparent" };
        }
        if (payoffChart) { payoffChart.destroy(); payoffChart = null; }
        // Do NOT manually scale for dpr; Chart.js handles this automatically.
        // Doing it manually causes blurry and thick lines.
        canvas.style.width  = '100%';
        canvas.style.height = '100%';
        const ctx2d = canvas.getContext('2d');
        
        payoffChart = new Chart(ctx2d, {
            type:"line",
            data:{ labels:exactPrices, datasets:[
                { 
                    label:"P&L", 
                    data:exactPayoffs, 
                    fill: {
                        target: 'origin',
                        above: 'rgba(46,227,126,0.25)',
                        below: 'rgba(255,70,70,0.25)'
                    }, 
                    segment: {
                        borderColor: ctx => (ctx.p0.parsed.y <= 0 && ctx.p1.parsed.y <= 0) ? 'rgba(255,70,70,0.9)' : 'rgba(46,227,126,0.9)'
                    },
                    borderWidth:1.5, 
                    pointRadius:0, 
                    tension:0, 
                    spanGaps:false 
                }
            ]},
            options:{
                responsive:true, maintainAspectRatio:false,
                interaction:{intersect:false, mode:"index"},
                plugins:{
                    legend:{display:false},
                    tooltip:{
                        callbacks:{
                            title: items => "Price: $"+parseFloat(items[0].label).toFixed(2),
                            label: item => { if (item.datasetIndex===2||item.raw===null) return null; const v=item.raw; return " P&L: "+(v>=0?"+":"")+"$"+v.toFixed(2); }
                        },
                        backgroundColor:isDark?"rgba(10,10,10,0.95)":"rgba(255,255,255,0.95)",
                        titleColor:isDark?"#fff":"#111", bodyColor:isDark?"#ccc":"#444",
                        borderColor:isDark?"rgba(255,255,255,0.1)":"rgba(0,0,0,0.1)", borderWidth:1, padding:10, cornerRadius:8,
                        filter:item=>item.datasetIndex<2
                    },
                    zoom:{ pan:{enabled:true,mode:"x"}, zoom:{wheel:{enabled:true},pinch:{enabled:true},mode:"x"} },
                    annotation:{annotations}
                },
                scales:{
                    x:{ type:"linear", ticks:{maxTicksLimit:10, color:textColor, font:{size:10,family:"Inter"}, callback:v=>"$"+Number(v).toFixed(0)}, grid:{color:gridColor} },
                    y:{ ticks:{ color:textColor, font:{size:10,family:"Inter"}, callback:v=>Math.abs(v)>=1000?"$"+(v/1000).toFixed(1)+"k":"$"+v.toFixed(0) }, grid:{color:gridColor} }
                },
                animation:{duration:400,easing:"easeInOutQuart"}
            }
        });
        canvas.ondblclick = () => payoffChart && payoffChart.resetZoom();
    }

    function updateStats() {
        const setText = (id, v) => { const el=document.getElementById(id); if(el) el.textContent=v; };
        if (legs.length === 0) {
            ["sbNetPremium","sbMaxProfit","sbMaxLoss","sbRiskReward","sbBreakevens","sbStrategyName"].forEach(id=>setText(id,"—"));
            return;
        }
        const { prices } = buildPriceRange();
        const payoffs    = prices.map(p => totalPayoff(p));
        const breakevens = findBreakevens(prices, payoffs);
        const max = Math.max(...payoffs), min = Math.min(...payoffs);
        let net = 0;
        legs.forEach(l => {
            if (l.type === "stock") {
                // No upfront cost in terms of option premium for stock (cost basis shown separately)
                net += 0;
            } else {
                net += (l.action==="buy"?-1:1) * l.premium * LOT_SIZE * l.qty;
            }
        });
        const fmt = v => { if (Math.abs(v)>1e7) return v>0?"Unlimited ∞":"Unlimited Loss ∞"; const s=v>=0?"+":""; return s+"$"+(Math.abs(v)>=1000?(v/1000).toFixed(2)+"k":v.toFixed(2)); };
        setText("sbNetPremium", (net>=0?"+":"")+"$"+Math.abs(net).toFixed(2)+" "+(net>=0?"Credit":"Debit"));
        setText("sbMaxProfit",  max >  1e6 ? "Unlimited ∞" : fmt(max));
        setText("sbMaxLoss",    min < -1e6 ? "Unlimited Loss ∞" : fmt(min));
        setText("sbStrategyName", classifyStrategy());
        if (breakevens.length===0) setText("sbBreakevens", payoffs[Math.floor(payoffs.length/2)]>=0?"Always profitable":"Never profitable");
        else setText("sbBreakevens", breakevens.map(b=>"$"+b.toFixed(2)).join("  /  "));
        const reward=Math.min(Math.abs(max),1e7), risk=Math.min(Math.abs(min),1e7);
        setText("sbRiskReward", (risk>0&&isFinite(reward)&&isFinite(risk))?(reward/risk).toFixed(2)+" : 1":(risk===0?"∞":"—"));
    }

    function updateLeg(idx, field, value) {
        if (idx < 0 || idx >= legs.length) return;
        const leg = legs[idx];
        if (field === 'action')  leg.action = value;
        if (field === 'type')    leg.type = value;
        if (field === 'qty')     leg.qty = parseInt(value) || 1;
        if (field === 'premium') leg.premium = parseFloat(value) || 0;
        if (field === 'strike')  leg.strike = parseFloat(value) || 0;
        if (field === 'expiry')  leg.expiry = value;
        renderLegs();
    }

    function renderLegs() {
        const container = document.getElementById("sbLegsContainer");
        const empty     = document.getElementById("sbLegsEmpty");
        if (!container) return;
        
        container.innerHTML = ""; // Clear existing content
        
        if (legs.length === 0) { 
            if(empty) empty.style.display=""; 
            container.appendChild(empty); // Keep empty state
            updateStats(); drawChart(); 
            return; 
        }
        
        if (empty) empty.style.display = "none";
        
        // Create table container
        const tableWrapper = document.createElement("div");
        tableWrapper.className = "w-full overflow-x-auto";
        
        const table = document.createElement("table");
        table.className = "w-full text-left border-collapse";
        
        // Table Header
        const thead = document.createElement("thead");
        thead.innerHTML = `
            <tr class="text-[10px] uppercase tracking-widest text-gray-500 border-b border-gray-200 dark:border-white/10">
                <th class="pb-2 font-bold px-2">Action</th>
                <th class="pb-2 font-bold px-2">Qty</th>
                <th class="pb-2 font-bold px-2">Expiration Date</th>
                <th class="pb-2 font-bold px-2">Strike</th>
                <th class="pb-2 font-bold px-2">Type</th>
                <th class="pb-2 font-bold px-2">Price</th>
                <th class="pb-2 font-bold px-2">Delta</th>
                <th class="pb-2 font-bold px-2">IV</th>
                <th class="pb-2 font-bold px-2 text-right"></th>
            </tr>
        `;
        table.appendChild(thead);
        
        const tbody = document.createElement("tbody");
        
        legs.forEach((leg, idx) => {
            const isStock = leg.type === "stock";
            const tr = document.createElement("tr");
            tr.className = "border-b border-gray-100 dark:border-white/5 hover:bg-gray-50 dark:hover:bg-white/5 transition-colors";
            
            // Action (Buy/Sell toggle)
            const actionBg = leg.action === "buy" ? "bg-red-100 text-red-600 dark:bg-red-900/30 dark:text-red-400" : "bg-green-100 text-green-600 dark:bg-green-900/30 dark:text-green-400";
            const actionText = leg.action === "buy" ? "Buy" : "Sell";
            const oppositeAction = leg.action === "buy" ? "sell" : "buy";
            
            // Type (Call/Put/Stock toggle)
            let typeBg, typeText;
            if (isStock) {
                typeBg = "bg-purple-100 text-purple-600 dark:bg-purple-900/30 dark:text-purple-400";
                typeText = "Stock";
            } else if (leg.type === "call") {
                typeBg = "bg-green-100 text-green-600 dark:bg-green-900/30 dark:text-green-400";
                typeText = "Call";
            } else {
                typeBg = "bg-red-100 text-red-600 dark:bg-red-900/30 dark:text-red-400";
                typeText = "Put";
            }
            const nextType = isStock ? "stock" : (leg.type === "call" ? "put" : "call"); // Simple toggle for options
            
            const inputClass = "bg-transparent border border-gray-200 dark:border-white/10 rounded px-2 py-1 text-sm font-bold w-full focus:outline-none focus:border-cyber-blue";
            
            tr.innerHTML = `
                <td class="py-2 px-2">
                    <button onclick="SB.updateLeg(${idx}, 'action', '${oppositeAction}')" class="px-3 py-1 rounded text-xs font-bold uppercase transition-colors ${actionBg}">
                        ${actionText}
                    </button>
                </td>
                <td class="py-2 px-2 w-20">
                    <input type="number" min="1" value="${leg.qty}" onchange="SB.updateLeg(${idx}, 'qty', this.value)" class="${inputClass}">
                </td>
                <td class="py-2 px-2 min-w-[120px]">
                    <input type="text" value="${isStock ? '-' : (leg.expiry || '')}" ${isStock ? 'disabled' : ''} onchange="SB.updateLeg(${idx}, 'expiry', this.value)" class="${inputClass} ${isStock ? 'opacity-50' : ''}">
                </td>
                <td class="py-2 px-2 w-24">
                    <input type="number" step="0.5" value="${leg.strike}" onchange="SB.updateLeg(${idx}, 'strike', this.value)" class="${inputClass}">
                </td>
                <td class="py-2 px-2">
                    <button onclick="${isStock ? '' : `SB.updateLeg(${idx}, 'type', '${nextType}')`}" class="px-3 py-1 rounded text-xs font-bold uppercase transition-colors ${typeBg} ${isStock ? 'cursor-default' : ''}">
                        ${typeText}
                    </button>
                </td>
                <td class="py-2 px-2 w-24">
                    <input type="number" step="0.01" min="0" value="${leg.premium.toFixed(2)}" ${isStock ? 'disabled' : ''} onchange="SB.updateLeg(${idx}, 'premium', this.value)" class="${inputClass} ${isStock ? 'opacity-50' : ''}">
                </td>
                <td class="py-2 px-2 text-sm font-bold text-gray-600 dark:text-gray-400">
                    ${isStock ? '1.00' : (leg.delta != null ? leg.delta.toFixed(2) : '-')}
                </td>
                <td class="py-2 px-2 text-sm font-bold text-gray-600 dark:text-gray-400">
                    ${isStock ? '-' : (leg.iv != null ? (leg.iv * 100).toFixed(1) + '%' : '-')}
                </td>
                <td class="py-2 px-2 text-right">
                    <button onclick="SB.removeLeg(${idx})" class="text-gray-400 hover:text-red-500 transition-colors p-1">
                        <i class="ph-bold ph-x text-lg"></i>
                    </button>
                </td>
            `;
            tbody.appendChild(tr);
        });
        
        table.appendChild(tbody);
        tableWrapper.appendChild(table);
        container.appendChild(tableWrapper);
        
        // Add manual leg buttons below table
        const actionsDiv = document.createElement("div");
        actionsDiv.className = "flex gap-2 mt-2";
        actionsDiv.innerHTML = `
            <button onclick="SB.addLeg({type:'call', action:'buy', strike:apiCache?.[currentSymbol]?.profile?.q?.price||0, premium:0, qty:1, expiry:'', iv:null})" class="px-3 py-1.5 text-[10px] font-bold uppercase tracking-wide bg-green-500 hover:bg-green-600 text-white rounded-lg transition-colors flex items-center gap-1 shadow-sm">
                <i class="ph-bold ph-plus"></i> Add Option Leg
            </button>
            <button onclick="SB.addLeg({type:'stock', action:'buy', strike:apiCache?.[currentSymbol]?.profile?.q?.price||0, premium:0, qty:100, expiry:'', iv:null})" class="px-3 py-1.5 text-[10px] font-bold uppercase tracking-wide bg-purple-500 hover:bg-purple-600 text-white rounded-lg transition-colors flex items-center gap-1 shadow-sm">
                <i class="ph-bold ph-plus"></i> Add Stock
            </button>
        `;
        container.appendChild(actionsDiv);
        
        updateStats(); drawChart();
    }

    function removeLeg(idx) { legs.splice(idx, 1); renderLegs(); }
    function addLeg(leg)     { legs.push(leg); renderLegs(); }
    function clearLegs()     { legs = []; renderLegs(); }

    function _styleTypeBtn(type) {
        const c=document.getElementById("sbLegTypeCall"),p=document.getElementById("sbLegTypePut"),s=document.getElementById("sbLegTypeStock");
        const base = "flex:1;padding:8px;font-size:11px;font-weight:700;text-transform:uppercase;border:none;cursor:pointer;transition:.15s;";
        if (c) c.style.cssText = base+(type==="call"?"background:#2ee37e;color:#000":"background:transparent;color:#9ca3af");
        if (p) p.style.cssText = base+(type==="put"?"background:#ff5050;color:#fff":"background:transparent;color:#9ca3af");
        if (s) s.style.cssText = base+(type==="stock"?"background:#a78bfa;color:#fff":"background:transparent;color:#9ca3af");
        // Adapt modal fields based on type
        const strikeLabel = document.getElementById("sbStrikePriceLabel");
        const premiumRow  = document.getElementById("sbPremiumRow");
        const qtyLabel    = document.getElementById("sbQtyLabel");
        const expiryRow   = document.getElementById("sbExpiryRow");
        const infoRow     = document.getElementById("sbLegInfoRow");
        if (type === "stock") {
            if (strikeLabel) strikeLabel.textContent = "Entry Price";
            if (premiumRow)  premiumRow.style.display = "none";
            if (qtyLabel)    qtyLabel.textContent = "Shares";
            if (expiryRow)   expiryRow.style.display = "none";
            if (infoRow)     infoRow.style.display = "none";
        } else {
            if (strikeLabel) strikeLabel.textContent = "Strike Price";
            if (premiumRow)  premiumRow.style.display = "";
            if (qtyLabel)    qtyLabel.textContent = "Quantity (lots)";
            if (expiryRow)   expiryRow.style.display = "";
            if (infoRow)     infoRow.style.display = "";
        }
    }
    function _styleActionBtn(action) {
        const b=document.getElementById("sbLegActionBuy"), s=document.getElementById("sbLegActionSell"); if(!b||!s) return;
        if (action==="buy") { b.style.cssText="flex:1;padding:8px;font-size:11px;font-weight:700;text-transform:uppercase;background:#00d4ff;color:#000;border:none;cursor:pointer"; s.style.cssText="flex:1;padding:8px;font-size:11px;font-weight:700;text-transform:uppercase;background:transparent;color:#9ca3af;border:none;cursor:pointer"; }
        else { s.style.cssText="flex:1;padding:8px;font-size:11px;font-weight:700;text-transform:uppercase;background:#ffb800;color:#000;border:none;cursor:pointer"; b.style.cssText="flex:1;padding:8px;font-size:11px;font-weight:700;text-transform:uppercase;background:transparent;color:#9ca3af;border:none;cursor:pointer"; }
    }

    function setType(type)     { _modal.type=type; _styleTypeBtn(type); }
    function setAction(action) { _modal.action=action; _styleActionBtn(action); }

    function openModal({ strike, premium, expiry, iv, delta, oi, type="call", action="buy" }={}) {
        _editingIdx = -1;   // reset to "add" mode
        setType(type); setAction(action);
        const G = id => document.getElementById(id);
        if(G("sbLegStrike"))  G("sbLegStrike").value   = strike!=null?strike:"";
        if(G("sbLegPremium")) G("sbLegPremium").value  = premium!=null?Number(premium).toFixed(2):"";
        if(G("sbLegExpiry"))  G("sbLegExpiry").value   = expiry||"";
        if(G("sbLegQty"))     G("sbLegQty").value      = type==="stock" ? 100 : 1;
        if(G("sbLegIV"))      G("sbLegIV").textContent    = iv!=null?(iv*100).toFixed(2)+"%":"—";
        if(G("sbLegDelta"))   G("sbLegDelta").textContent = delta!=null?delta.toFixed(3):"—";
        if(G("sbLegOI"))      G("sbLegOI").textContent    = oi!=null?Number(oi).toLocaleString():"—";
        const btn = document.getElementById("sbLegAddBtn");
        if (btn) btn.textContent = "\u271A  Add to Strategy";
        const modal = document.getElementById("sbLegModal"); if(modal) modal.classList.remove("hidden");
    }

    function editLeg(idx) {
        if (idx < 0 || idx >= legs.length) return;
        _editingIdx = idx;
        const leg = legs[idx];
        setType(leg.type); setAction(leg.action);
        const G = id => document.getElementById(id);
        if(G("sbLegStrike"))  G("sbLegStrike").value   = leg.strike;
        if(G("sbLegPremium")) G("sbLegPremium").value  = leg.premium.toFixed(2);
        if(G("sbLegExpiry"))  G("sbLegExpiry").value   = leg.expiry||"";
        if(G("sbLegQty"))     G("sbLegQty").value      = leg.qty;
        if(G("sbLegIV"))      G("sbLegIV").textContent    = leg.iv!=null?(leg.iv*100).toFixed(2)+"%":"—";
        if(G("sbLegDelta"))   G("sbLegDelta").textContent = "—";
        if(G("sbLegOI"))      G("sbLegOI").textContent    = "—";
        const btn = document.getElementById("sbLegAddBtn");
        if (btn) btn.textContent = "\u270E  Update Leg";
        const modal = document.getElementById("sbLegModal"); if(modal) modal.classList.remove("hidden");
    }

    function confirmAddLeg() {
        const G = id => document.getElementById(id);
        const strike  = parseFloat(G("sbLegStrike").value);
        const qty     = parseInt(G("sbLegQty").value) || (_modal.type==="stock" ? 100 : 1);
        const expiry  = G("sbLegExpiry").value || "";
        const ivTxt   = G("sbLegIV").textContent;
        const iv      = ivTxt !== "—" ? parseFloat(ivTxt) / 100 : null;
        if (isNaN(strike)) { alert("Please enter a valid Strike / Entry Price."); return; }

        let newLeg;
        if (_modal.type === "stock") {
            newLeg = { type:"stock", action:_modal.action, strike, premium:0, qty, expiry:"", iv:null };
        } else {
            const premium = parseFloat(G("sbLegPremium").value);
            if (isNaN(premium)||premium<0) { alert("Please enter a valid Premium value."); return; }
            newLeg = { type:_modal.type, action:_modal.action, strike, premium, qty, expiry, iv };
        }

        if (_editingIdx >= 0 && _editingIdx < legs.length) {
            legs[_editingIdx] = newLeg;   // update existing
            _editingIdx = -1;
        } else {
            legs.push(newLeg);            // add new
        }
        renderLegs();
        const modal = document.getElementById("sbLegModal"); if(modal) modal.classList.add("hidden");
    }

    function _nearestStrike(target, side) {
        const select=document.getElementById("optionsExpirationSelect"), expiry=select?.value;
        if (!expiry||!currentOptionsData?.groupedByExpiry?.[expiry]) return null;
        const sideData=currentOptionsData.groupedByExpiry[expiry][side]; if(!sideData) return null;
        const strikes=Object.keys(sideData).map(Number).sort((a,b)=>a-b); if(!strikes.length) return null;
        const closest=strikes.reduce((p,c)=>Math.abs(c-target)<Math.abs(p-target)?c:p);
        const data=sideData[closest], snap=data?.snapshot;
        const expStr=select.options[select.selectedIndex]?.text?.split(" (")[0]||expiry;
        const bid=snap?.latestQuote?.bp??snap?.latest_quote?.bp;
        const ask=snap?.latestQuote?.ap??snap?.latest_quote?.ap;
        const ltp=snap?.latestTrade?.p??snap?.latest_trade?.p;
        const prem=(bid!=null&&ask!=null)?(bid+ask)/2:(ltp||0);
        return { strike:closest, premium:prem, expiry:expStr, iv:snap?.impliedVolatility??snap?.implied_volatility, oi:data?.contract?.open_interest };
    }

    const PRESETS = {
        long_call:        s => { const a=_nearestStrike(s,"calls"); if(!a) return null; return [{type:"call",action:"buy",...a,qty:1}]; },
        long_put:         s => { const a=_nearestStrike(s,"puts");  if(!a) return null; return [{type:"put",action:"buy",...a,qty:1}]; },
        bull_call_spread: s => { const a=_nearestStrike(s,"calls"),b=_nearestStrike(s*1.04,"calls"); if(!a||!b) return null; return [{type:"call",action:"buy",...a,qty:1},{type:"call",action:"sell",...b,qty:1}]; },
        bear_put_spread:  s => { const a=_nearestStrike(s,"puts"), b=_nearestStrike(s*0.96,"puts");  if(!a||!b) return null; return [{type:"put",action:"buy",...a,qty:1},{type:"put",action:"sell",...b,qty:1}]; },
        straddle:         s => { const c=_nearestStrike(s,"calls"),p=_nearestStrike(s,"puts"); if(!c||!p) return null; return [{type:"call",action:"buy",...c,qty:1},{type:"put",action:"buy",...p,qty:1}]; },
        strangle:         s => { const c=_nearestStrike(s*1.03,"calls"),p=_nearestStrike(s*0.97,"puts"); if(!c||!p) return null; return [{type:"call",action:"buy",...c,qty:1},{type:"put",action:"buy",...p,qty:1}]; },
        iron_condor:      s => { const sc=_nearestStrike(s*1.05,"calls"),bc=_nearestStrike(s*1.10,"calls"),sp=_nearestStrike(s*0.95,"puts"),bp=_nearestStrike(s*0.90,"puts"); if(!sc||!bc||!sp||!bp) return null; return [{type:"call",action:"sell",...sc,qty:1},{type:"call",action:"buy",...bc,qty:1},{type:"put",action:"sell",...sp,qty:1},{type:"put",action:"buy",...bp,qty:1}]; },
        butterfly:        s => { const lo=_nearestStrike(s*0.95,"calls"),mid=_nearestStrike(s,"calls"),hi=_nearestStrike(s*1.05,"calls"); if(!lo||!mid||!hi) return null; return [{type:"call",action:"buy",...lo,qty:1},{type:"call",action:"sell",...mid,qty:2},{type:"call",action:"buy",...hi,qty:1}]; },
        // ── Stock-based strategies
        covered_call:       s => { const c=_nearestStrike(s*1.02,"calls"); if(!c) return null; return [{type:"stock",action:"buy",strike:s,premium:0,qty:100,expiry:"",iv:null},{type:"call",action:"sell",...c,qty:1}]; },
        protective_put:     s => { const p=_nearestStrike(s*0.98,"puts"); if(!p) return null; return [{type:"stock",action:"buy",strike:s,premium:0,qty:100,expiry:"",iv:null},{type:"put",action:"buy",...p,qty:1}]; },
        cash_secured_put:   s => { const p=_nearestStrike(s,"puts"); if(!p) return null; return [{type:"put",action:"sell",...p,qty:1}]; },
        collar:             s => { const c=_nearestStrike(s*1.03,"calls"),p=_nearestStrike(s*0.97,"puts"); if(!c||!p) return null; return [{type:"stock",action:"buy",strike:s,premium:0,qty:100,expiry:"",iv:null},{type:"call",action:"sell",...c,qty:1},{type:"put",action:"buy",...p,qty:1}]; },
        married_put:        s => { const p=_nearestStrike(s,"puts"); if(!p) return null; return [{type:"stock",action:"buy",strike:s,premium:0,qty:100,expiry:"",iv:null},{type:"put",action:"buy",...p,qty:1}]; },
    };

    function applyPreset(name) {
        const spot=apiCache?.[currentSymbol]?.profile?.q?.price;
        if (!spot) { alert("Please load a stock symbol first."); return; }
        const fn=PRESETS[name]; if(!fn) return;
        const newLegs=fn(spot);
        if (!newLegs) { alert("Options data not loaded. Please select an expiration first."); return; }
        legs=[]; newLegs.forEach(l=>legs.push(l)); renderLegs();
    }

    function onRowClick({ strike, callPrem, putPrem, callIV, putIV, callOI, putOI, expiry }) {
        const type = callPrem != null && callPrem > 0 ? "call" : "put";
        const premium = type === "call" ? callPrem : putPrem;
        const iv = type === "call" ? callIV : putIV;
        addLeg({
            type,
            action: "buy",
            strike,
            premium: premium || 0,
            qty: 1,
            expiry: expiry || "",
            iv: iv || null
        });
    }

    return { removeLeg, addLeg, clearLegs, openModal, editLeg, updateLeg, confirmAddLeg, setType, setAction, onRowClick, applyPreset };
})();

function sbSetType(t)           { SB.setType(t); }
function sbSetAction(a)         { SB.setAction(a); }
function sbConfirmAddLeg()      { SB.confirmAddLeg(); }
function clearStrategyLegs()    { SB.clearLegs(); }
function applyPresetStrategy(n) { SB.applyPreset(n); }
