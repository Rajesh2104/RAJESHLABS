const fs = require('fs');
const state = fs.readFileSync('01-core-state.js', 'utf8');
const apikeyMatch = state.match(/API_KEY\s*=\s*[\`\"']([^\`\"']+)[\`\"']/);
const apikey = apikeyMatch ? apikeyMatch[1] : '';
console.log('key:', apikey.substring(0,5));
fetch('https://financialmodelingprep.com/api/v3/income-statement/AAPL?period=quarter&limit=4&apikey=' + apikey)
.then(res => res.json())
.then(data => {
  if(!data || !data.length) { console.log('no data'); return; }
  const vals = data.map(q => q.revenue).filter(v => typeof v === 'number');
  console.log('revenue type:', typeof data[0].revenue, 'val:', data[0].revenue);
  console.log('sum:', vals.reduce((a,b)=>a+b, 0));
});
