const fs = require('fs');

async function testFetch() {
    const sym = "NVDA";
    const eulerKey = "REMOVED";

    const fetchEulerpool = async (paths) => {
        for (let p of paths) {
            try {
                let url = `https://api.eulerpool.com/api/1/equity/${p}/${sym}?token=${eulerKey}`;
                let r = await fetch(url);
                if (!r.ok) continue;
                let d = await r.json();
                
                if (d.annualReports && Array.isArray(d.annualReports) && d.annualReports.length > 0) return d.annualReports;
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

    const iData = await fetchEulerpool(["incomestatement", "income-statement", "income_statement", "incomestatements", "financials/income-statement"]);
    
    console.log("Total records:", iData.length);
    const getDateStr = (r) => r.date || r.Date || r.period || r.Period || r.fiscalDateEnding || String(r.calendarYear || r.year || new Date().getFullYear());
    const getYear = (r) => String(getDateStr(r)).substring(0,4);
    
    iData.forEach(r => r.yearExtracted = getYear(r));
    
    iData.sort((a,b) => Number(b.yearExtracted) - Number(a.yearExtracted)).slice(0, 10).forEach(r => {
        console.log(`Year: ${r.yearExtracted}, Rev: ${r.revenue || r.totalRevenue || r.sales}, Gross: ${r.grossProfit || r.grossIncome || r.gross}`);
    });
}
testFetch();
