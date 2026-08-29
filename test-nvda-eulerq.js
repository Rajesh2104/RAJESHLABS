const fs = require('fs');

async function testFetch() {
    const sym = "NVDA";
    const eulerKey = "REMOVED";

    let url = `https://api.eulerpool.com/api/1/equity/income-statement/${sym}?token=${eulerKey}&period=quarter&freq=Q&type=quarterly`;
    let r = await fetch(url);
    let d = await r.json();
    
    let eulerQ = d.quarterlyReports || d.data || d;
    if (Array.isArray(eulerQ)) {
        let ttm = 0;
        eulerQ.slice(0,4).forEach(q => {
            console.log(`Qtr: ${q.fiscalDateEnding || q.date}, Rev: ${q.revenue || q.totalRevenue || q.sales}`);
            ttm += (q.revenue || q.totalRevenue || q.sales || 0);
        });
        console.log("TTM Rev:", ttm);
    } else {
        console.log(d);
    }
}
testFetch();
