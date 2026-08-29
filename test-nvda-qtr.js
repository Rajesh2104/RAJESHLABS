const fs = require('fs');

async function testFetch() {
    const sym = "NVDA";
    const fmpKey = "REMOVED";
    
    let url = `https://financialmodelingprep.com/api/v3/income-statement/${sym}?period=quarter&apikey=${fmpKey}`;
    let r = await fetch(url);
    let qtrData = await r.json();
    
    let ttmRev = 0;
    qtrData.slice(0,4).forEach(q => {
        console.log(`Qtr: ${q.date}, Rev: ${q.revenue}`);
        ttmRev += q.revenue;
    });
    console.log("TTM Rev:", ttmRev);
}
testFetch();
