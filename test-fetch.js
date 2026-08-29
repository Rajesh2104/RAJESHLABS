const fs = require('fs');

async function testFetch() {
    const sym = "AAPL";
    const eulerKey = "REMOVED";
    const fmpKey = "REMOVED";

    const fetchEulerpool = async (paths, isQtr = false) => {
        for (let p of paths) {
            try {
                let url = `https://api.eulerpool.com/api/1/equity/${p}/${sym}?token=${eulerKey}`;
                if (isQtr) url += "&period=quarter&freq=Q&type=quarterly";
                let r = await fetch(url);
                if (!r.ok) continue;
                let d = await r.json();
                
                if (d.quarterlyReports && isQtr && Array.isArray(d.quarterlyReports) && d.quarterlyReports.length > 0) return d.quarterlyReports;
                if (d.annualReports && !isQtr && Array.isArray(d.annualReports) && d.annualReports.length > 0) return d.annualReports;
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

    const [iData, cData] = await Promise.all([
        fetchEulerpool(["incomestatement", "income-statement", "income_statement", "incomestatements", "financials/income-statement"]),
        fetchEulerpool(["cashflow", "cashflowstatement", "cash-flow", "financials/cash-flow"])
    ]);
    
    const safeFmpFetch = async (endpoint) => {
        try {
            const res = await fetch(`https://financialmodelingprep.com/stable/${endpoint}?symbol=${sym}&period=quarter&limit=5&apikey=${fmpKey}`);
            if (!res.ok) return [];
            const text = await res.text();
            try {
                const data = JSON.parse(text);
                return Array.isArray(data) ? data : [];
            } catch(e) { return []; }
        } catch(e) { return []; }
    };

    const [rawIQ, rawCQ] = await Promise.all([
        safeFmpFetch("income-statement"),
        safeFmpFetch("cash-flow-statement")
    ]);

    const isAuthenticQuarterly = (arr) => arr && arr.length > 0;
    
    const iDataQ = isAuthenticQuarterly(rawIQ) ? rawIQ : [];
    const cDataQ = isAuthenticQuarterly(rawCQ) ? rawCQ : [];
    
    const getDateStr = (r) => r.date || r.Date || r.period || r.Period || r.fiscalDateEnding || String(r.calendarYear || r.year || new Date().getFullYear());
    const getYear = (r) => String(getDateStr(r)).substring(0,4);

    const allYears = Array.from(new Set([
        ...iData.map(getYear), ...cData.map(getYear)
    ].filter(y => y && y !== "unde" && !isNaN(Number(y))))).sort((a,b) => b - a).slice(0, 25);

    const mergedAnn = [];
    allYears.forEach(yStr => {
        const i = iData.find(r => getYear(r) === yStr) || {};
        const c = cData.find(r => getYear(r) === yStr) || {};
        mergedAnn.push({ ...c, ...i, fiscalDateEnding: yStr });
    });

    const allQtrDates = Array.from(new Set([
        ...iDataQ.map(getDateStr), ...cDataQ.map(getDateStr)
    ].filter(y => y && y !== "unde" && !isNaN(Number(String(y).substring(0,4)))))).sort((a,b) => new Date(b) - new Date(a)).slice(0, 36);

    const mergedQtr = [];
    allQtrDates.forEach(dateStr => {
        const fuzzyMatch = (arr) => arr.find(r => getDateStr(r) === dateStr) || {};
        const i = fuzzyMatch(iDataQ);
        const c = fuzzyMatch(cDataQ);
        mergedQtr.push({ ...c, ...i, fiscalDateEnding: dateStr });
    });

    let scaleFactor = 1;
    let recentAnnRev = 0;
    let recentQtrRev = 0;
    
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
        recentAnnRev = Math.abs(getRev(mergedAnn.find(r => getRev(r) !== 0) || {}));
        recentQtrRev = Math.abs(getRev(mergedQtr.find(r => getRev(r) !== 0) || {}));
        
        if (recentAnnRev > 0 && recentQtrRev > 0) {
            const ratio = (recentQtrRev * 4) / recentAnnRev;
            if (ratio > 500 && ratio < 2000) scaleFactor = 1000;
            else if (ratio > 500000 && ratio < 2000000) scaleFactor = 1000000;
        }
    }

    console.log("recentAnnRev:", recentAnnRev);
    console.log("recentQtrRev:", recentQtrRev);
    console.log("scaleFactor:", scaleFactor);
}
testFetch();
