exports.handler = async (event, context) => {
    // Only allow POST requests for the proxy to avoid URL limits and ensure uniform handling
    if (event.httpMethod !== 'POST') {
        return { statusCode: 405, body: 'Method Not Allowed' };
    }

    try {
        const { service, endpoint, method, body, headers } = JSON.parse(event.body);

        if (!service || (service !== 'config' && !endpoint)) {
            return { statusCode: 400, body: JSON.stringify({ error: 'Missing service or endpoint' }) };
        }

        let url = '';
        const fetchOptions = {
            method: method || 'GET',
            headers: { 'Content-Type': 'application/json', ...(headers || {}) },
        };

        if (body && (fetchOptions.method === 'POST' || fetchOptions.method === 'PUT')) {
            fetchOptions.body = JSON.stringify(body);
        }

        switch (service) {
            case 'fmp': {
                const fmpKey = process.env.FMP_KEY || process.env.VITE_FMP_KEY;
                const separator = endpoint.includes('?') ? '&' : '?';
                url = `https://financialmodelingprep.com${endpoint}${separator}apikey=${fmpKey}`;
                break;
            }
            case 'eulerpool': {
                const eulerKey = process.env.EULERPOOL_KEY || process.env.VITE_EULERPOOL_KEY;
                const eulerSep = endpoint.includes('?') ? '&' : '?';
                url = `https://api.eulerpool.com${endpoint}${eulerSep}token=${eulerKey}`;
                break;
            }
            case 'finnhub': {
                const finnhubKey = process.env.FINNHUB_KEY || process.env.VITE_FINNHUB_KEY;
                const fhSep = endpoint.includes('?') ? '&' : '?';
                url = `https://finnhub.io/api/v1${endpoint}${fhSep}token=${finnhubKey}`;
                break;
            }
            case 'gemini': {
                const geminiKey = process.env.GEMINI_KEY || process.env.VITE_GEMINI_KEY;
                url = `https://generativelanguage.googleapis.com${endpoint}?key=${geminiKey}`;
                break;
            }
            case 'alpaca': {
                const alpacaKey = process.env.ALPACA_KEY || process.env.VITE_ALPACA_KEY;
                const alpacaSecret = process.env.ALPACA_SECRET || process.env.VITE_ALPACA_SECRET;
                url = `https://data.alpaca.markets${endpoint}`;
                fetchOptions.headers['APCA-API-KEY-ID'] = alpacaKey;
                fetchOptions.headers['APCA-API-SECRET-KEY'] = alpacaSecret;
                break;
            }
            case 'alpaca-paper': {
                const alpacaKey = process.env.ALPACA_KEY || process.env.VITE_ALPACA_KEY;
                const alpacaSecret = process.env.ALPACA_SECRET || process.env.VITE_ALPACA_SECRET;
                url = `https://paper-api.alpaca.markets${endpoint}`;
                fetchOptions.headers['APCA-API-KEY-ID'] = alpacaKey;
                fetchOptions.headers['APCA-API-SECRET-KEY'] = alpacaSecret;
                break;
            }
            case 'config': {
                return {
                    statusCode: 200,
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        alpacaKey: process.env.ALPACA_KEY || process.env.VITE_ALPACA_KEY,
                        alpacaSecret: process.env.ALPACA_SECRET || process.env.VITE_ALPACA_SECRET,
                        supabaseUrl: process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL,
                        supabaseAnonKey: process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY
                    })
                };
            }
            default:
                return { statusCode: 400, body: JSON.stringify({ error: 'Invalid service' }) };
        }

        const response = await fetch(url, fetchOptions);
        
        // We'll return the response as text, because some APIs might return CSV or plain text
        const data = await response.text();

        return {
            statusCode: response.status,
            headers: {
                'Content-Type': response.headers.get('content-type') || 'application/json'
            },
            body: data
        };

    } catch (error) {
        console.error("Proxy error:", error);
        return {
            statusCode: 500,
            body: JSON.stringify({ error: error.message || 'Internal Server Error' })
        };
    }
};
