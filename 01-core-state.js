    const $ = id => document.getElementById(id);
    const $$ = sel => document.querySelectorAll(sel);

    const CURRENT_YEAR = new Date().getFullYear();

    let currentSymbol = "";
    let currentAppView = "dashboard";
    let currentPeriod = "annual";
    let currentStatementType = "income";
    let visualsChartType = "bar";
    let displayUnit = "auto";
    const apiCache = {};
    
    var watchlists = [];
    var activeWatchlistId = null;

    let sliderLabels = [];
    let selectedYearRange = [0, 25];
    let selectedVisualsYearRange = [0, 25];
    let sliderDebounceTimer;

    let visualsChartInstance = null;
    let aiAnalysisChartInstance = null;
    let tdChartInstance = null;
    let currentTdRange = "1Y"; 
    let rawDailyData = [];     



    window.proxyFetch = async function(service, endpoint, options = {}) {
        const res = await fetch('/.netlify/functions/api', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                service,
                endpoint,
                method: options.method || 'GET',
                body: options.body,
                headers: options.headers
            })
        });
        return res;
    };

    function setStatus(msg, type = "info") {
      const el = $("statusToast");
      if(!el) return;
      const colors = { error: "text-cyber-red", success: "text-cyber-green", info: "text-gray-500 dark:text-gray-400", loading: "text-cyber-blue" };
      el.innerHTML = msg ? `<span class="${colors[type]} font-bold">${msg}</span>` : "";
      if (type !== "loading") setTimeout(() => el.innerHTML = "", 5000);
    }
    
    const fmt = (n, isCompact = false) => {
      if (n === null || n === undefined || isNaN(n)) return "0";
      const a = Math.abs(n), s = n < 0 ? "-" : "";
      if (displayUnit === 'B' || (isCompact && a >= 1e9 && displayUnit === 'auto')) return s + (a / 1e9).toFixed(2) + "B";
      if (displayUnit === 'M' || (isCompact && a >= 1e6 && displayUnit === 'auto')) return s + (a / 1e6).toFixed(2) + "M";
      if (a >= 1e12) return s + (a/1e12).toFixed(2) + "T";
      if (a >= 1e9) return s + (a/1e9).toFixed(2) + "B";
      if (a >= 1e6) return s + (a/1e6).toFixed(2) + "M";
      return s + a.toLocaleString(undefined, { maximumFractionDigits: 2 });
    };

    const getVal = (r, keys) => {
      if (!r) return 0;
      const norm = {};
      for (let k in r) {
        if (r[k] !== null && r[k] !== undefined) {
          norm[String(k).toLowerCase().replace(/[^a-z0-9]/g, '')] = r[k];
        }
      }
      for (let k of keys) {
        const nk = String(k).toLowerCase().replace(/[^a-z0-9]/g, '');
        if (norm[nk] !== undefined && norm[nk] !== '') {
          const val = parseFloat(String(norm[nk]).replace(/,/g, ''));
          if (!isNaN(val)) return val;
        }
      }
      return 0;
    };

    const metrics = {
      income: { 
          "REVENUE": { k: ["revenue", "totalrevenue", "sales", "operatingrevenue", "netrevenue"] }, 
          "GROSS INCOME": { k: ["grossprofit", "grossincome", "gross"] },
          "EBIT": { k: ["ebit", "operatingincome", "opincome", "operatingprofit"] },
          "NET INCOME": { k: ["netincome", "profit", "netprofit", "netincomeavailabletocommonshareholders"] }, 
          "EPS": { fn: r => {
              let eps = getVal(r, ["eps", "epsdiluted", "earningpershare", "earningspershare", "dilutedeps", "basiceps", "reportedeps", "netearningspershare", "basicdilutedeps"]);
              if (eps !== 0) return eps;
              let ni = getVal(r, ["netincome", "profit", "netprofit", "netincomeavailabletocommonshareholders"]);
              let shares = getVal(r, ["sharesoutstanding", "shares", "weightedsharesoutstanding", "basicaverageshares"]);
              if (ni !== 0 && shares !== 0) {
                  let calc = ni / shares;
                  if (Math.abs(calc) < 10000) return calc; 
              }
              return 0;
          }, noScale: true },
          "SHARES": { k: ["sharesoutstanding", "shares", "weightedsharesoutstanding", "basicaverageshares"] },
          "FREE CASH FLOW": { fn: r => {
              let fcf = getVal(r, ["freecashflow", "fcf", "netfreecashflow", "cashflowfree", "freecashflows"]);
              if (fcf !== 0) return fcf;
              let op = getVal(r, ["operatingcashflow", "cashflowfromoperations", "netcashfromoperatingactivities", "netcashprovidedbyoperatingactivities"]);
              let capEx = getVal(r, ["capitalexpenditure", "capitalexpenditures", "capex", "propertyplantandequipmentadditions", "paymentsforpropertyplantandequipment"]);
              if (op !== 0) return op - Math.abs(capEx);
              return 0;
          }}
      },
      margins: {
          "GROSS MARGIN": { fn: r => {
              let rev = getVal(r, ["revenue", "totalrevenue", "sales", "operatingrevenue", "netrevenue"]);
              let gp = getVal(r, ["grossprofit", "grossincome", "gross"]);
              return rev ? (gp / rev) * 100 : 0;
          }, pct: true },
          "OPERATING MARGIN": { fn: r => {
              let rev = getVal(r, ["revenue", "totalrevenue", "sales", "operatingrevenue", "netrevenue"]);
              let op = getVal(r, ["ebit", "operatingincome", "opincome", "operatingprofit"]);
              return rev ? (op / rev) * 100 : 0;
          }, pct: true },
          "NET MARGIN": { fn: r => {
              let rev = getVal(r, ["revenue", "totalrevenue", "sales", "operatingrevenue", "netrevenue"]);
              let ni = getVal(r, ["netincome", "profit", "netprofit", "netincomeavailabletocommonshareholders"]);
              return rev ? (ni / rev) * 100 : 0;
          }, pct: true },
          "FCF MARGIN": { fn: r => {
              let rev = getVal(r, ["revenue", "totalrevenue", "sales", "operatingrevenue", "netrevenue"]);
              let fcf = getVal(r, ["freecashflow", "fcf", "netfreecashflow", "cashflowfree", "freecashflows"]);
              if (fcf === 0) {
                  let op = getVal(r, ["operatingcashflow", "cashflowfromoperations", "netcashfromoperatingactivities", "netcashprovidedbyoperatingactivities"]);
                  let capEx = getVal(r, ["capitalexpenditure", "capitalexpenditures", "capex", "propertyplantandequipmentadditions", "paymentsforpropertyplantandequipment"]);
                  fcf = op !== 0 ? op - Math.abs(capEx) : 0;
              }
              return rev ? (fcf / rev) * 100 : 0;
          }, pct: true }
      },
      balance: {
          "TOTAL ASSETS": { k: ["totalassets", "assets"] },
          "TOTAL LIABILITIES": { k: ["totalliabilities", "liabilities"] },
          "TOTAL EQUITY": { k: ["totalequity", "equity", "shareholdersequity"] },
          "CASH & EQUIV": { k: ["cashequivalents", "cashandcashequivalents", "cash"] },
          "TOTAL DEBT": { k: ["totaldebt", "debt"] }
      },
      cashflow: {
          "OPERATING CASH": { k: ["operatingcashflow", "cashflowfromoperations", "netcashfromoperatingactivities", "netcashprovidedbyoperatingactivities", "netoperatingcashflow"] },
          "INVESTING CASH": { k: ["investingcashflow", "netcashusedforinvestingactivities", "cashflowfrominvesting", "netinvestingcashflow"] },
          "FINANCING CASH": { k: ["financingcashflow", "netcashusedprovidedbyfinancingactivities", "cashflowfromfinancing", "netcashfinancingactivities"] }
      }
    };

    function showModal({ title, msg, type = 'confirm', inputVal = '', onConfirm }) {
      if(!$("customModalTitle")) return;
      $("customModalTitle").textContent = title;
      $("customModalMsg").textContent = msg || "";
      $("customModalMsg").className = msg ? "text-xs md:text-sm text-gray-700 dark:text-gray-300" : "hidden";
      
      const inp = $("customModalInput");
      if (type === 'prompt') {
        inp.classList.remove("hidden");
        inp.value = inputVal;
        setTimeout(() => inp.focus(), 100);
      } else {
        inp.classList.add("hidden");
      }

      const modal = $("customModal");
      const box = $("customModalBox");
      modal.classList.remove("hidden");
      modal.classList.add("flex");
      
      setTimeout(() => {
        modal.classList.remove("opacity-0");
        box.classList.remove("scale-95");
      }, 10);

      const cleanup = () => {
        modal.classList.add("opacity-0");
        box.classList.add("scale-95");
        setTimeout(() => {
          modal.classList.add("hidden");
          modal.classList.remove("flex");
        }, 200);
      };

      $("customModalCancel").onclick = cleanup;
      $("customModalConfirm").onclick = () => {
        const val = type === 'prompt' ? inp.value : null;
        onConfirm(val);
        cleanup();
      };
      
      inp.onkeydown = (e) => {
        if (e.key === 'Enter') $("customModalConfirm").click();
        if (e.key === 'Escape') $("customModalCancel").click();
      };
    }

    const getGridColor = () => document.documentElement.classList.contains("dark") ? "rgba(255,255,255,0.05)" : "rgba(0,0,0,0.08)";
    const getTextColor = () => document.documentElement.classList.contains("dark") ? "#9ca3af" : "#4b5563";

