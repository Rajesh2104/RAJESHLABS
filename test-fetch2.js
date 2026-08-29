const fs = require('fs');

async function testFetch() {
  const token = 'REMOVED';
  
  const bsRes = await fetch(`https://api.eulerpool.com/api/1/fundamentals/financials/AAPL/balance-sheet?token=${token}`, {
    method: 'GET',
    headers: {
      'Accept': 'application/json',
    },
  });
  const bsData = await bsRes.json();
  console.log("Balance Sheet Response:", bsData);
}

testFetch().catch(console.error);
