const fs = require('fs');

const mergedAnn = [{ revenue: 214285, year: '2024' }];
const mergedQtr = [{ revenue: 75000000000, year: '2024' }];

let scaleFactor = 1;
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
    const recentAnnRev = Math.abs(getRev(mergedAnn.find(r => getRev(r) !== 0) || {}));
    const recentQtrRev = Math.abs(getRev(mergedQtr.find(r => getRev(r) !== 0) || {}));
    
    console.log("recentAnnRev:", recentAnnRev);
    console.log("recentQtrRev:", recentQtrRev);
    
    if (recentAnnRev > 0 && recentQtrRev > 0) {
        const ratio = (recentQtrRev * 4) / recentAnnRev;
        console.log("ratio:", ratio);
        if (ratio > 500 && ratio < 2000) scaleFactor = 1000;
        else if (ratio > 500000 && ratio < 2000000) scaleFactor = 1000000;
    }
}

console.log("scaleFactor:", scaleFactor);
