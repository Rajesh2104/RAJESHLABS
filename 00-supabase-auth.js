// 00-supabase-auth.js

let supabaseClient = null;
let currentUser = null;

async function initAuth() {
    let supabaseUrl = localStorage.getItem("ra_supabase_url") || '';
    let supabaseAnonKey = '';
    
    try {
        const configRes = await window.proxyFetch('config', '');
        if (configRes.ok) {
            const config = await configRes.json();
            supabaseUrl = config.supabaseUrl || supabaseUrl;
            supabaseAnonKey = config.supabaseAnonKey || '';
        }
    } catch(e) {
        console.error("Failed to load Supabase config:", e);
    }
    
    if (window.supabase && supabaseUrl && supabaseAnonKey) {
        try {
            supabaseClient = window.supabase.createClient(supabaseUrl, supabaseAnonKey);
        } catch (e) {
            console.error("Supabase init error:", e);
            return;
        }
    } else {
        return;
    }
    
    // Get current session on load
    const { data: { session }, error } = await supabaseClient.auth.getSession();
    currentUser = session?.user || null;
    
    updateAuthUI();

    // Listen for auth changes
    supabaseClient.auth.onAuthStateChange((_event, session) => {
        currentUser = session?.user || null;
        updateAuthUI();
        
        // When auth changes, sync watchlist
        if (currentUser) {
            syncWatchlistsFromSupabase();
        } else {
            // Revert to local storage if logged out
            loadLocalWatchlists();
            if (typeof updateWlSidebar === 'function') updateWlSidebar();
            if (typeof renderWatchlist === 'function') renderWatchlist();
        }
    });
    
    if (currentUser) {
        syncWatchlistsFromSupabase();
    }
}

function showAuthModal() {
    // Check if modal already exists
    if (document.getElementById('supabaseAuthModal')) {
        document.getElementById('supabaseAuthModal').classList.remove('hidden');
        document.getElementById('supabaseAuthModal').classList.add('flex');
        return;
    }

    // Create modal HTML
    const modalHtml = `
        <div id="supabaseAuthModal" class="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm transition-opacity">
            <div class="glass-panel w-full max-w-sm rounded-2xl p-6 shadow-2xl border border-gray-200 dark:border-white/10 relative overflow-hidden">
                <button onclick="closeAuthModal()" class="absolute top-4 right-4 p-2 rounded-full text-gray-400 hover:text-gray-900 dark:hover:text-white transition-colors bg-black/5 dark:bg-white/5">
                    <i class="ph-bold ph-x"></i>
                </button>
                
                <h3 class="text-xl font-bold mb-6 text-gray-900 dark:text-white uppercase tracking-tight">Account Access</h3>
                
                <div class="flex flex-col gap-4">
                    <div>
                        <label class="block text-[10px] font-bold text-gray-500 uppercase tracking-wider mb-1.5 ml-1">Email Address</label>
                        <input type="email" id="authEmailInput" class="w-full bg-white/50 dark:bg-black/30 border border-gray-300 dark:border-white/10 rounded-xl px-4 py-2.5 text-sm outline-none focus:border-cyber-blue focus:ring-1 focus:ring-cyber-blue transition-all" placeholder="name@example.com" />
                    </div>
                    <div>
                        <label class="block text-[10px] font-bold text-gray-500 uppercase tracking-wider mb-1.5 ml-1">Password</label>
                        <input type="password" id="authPasswordInput" class="w-full bg-white/50 dark:bg-black/30 border border-gray-300 dark:border-white/10 rounded-xl px-4 py-2.5 text-sm outline-none focus:border-cyber-blue focus:ring-1 focus:ring-cyber-blue transition-all" placeholder="••••••••" />
                    </div>
                    
                    <div id="authErrorMsg" class="hidden text-xs font-bold text-cyber-red bg-cyber-red/10 border border-cyber-red/20 px-3 py-2 rounded-lg mt-1"></div>
                    
                    <div class="flex flex-col gap-2 mt-2">
                        <button onclick="handleSignIn()" class="w-full py-2.5 rounded-xl bg-cyber-blue hover:bg-cyber-blue/90 text-white text-sm font-bold tracking-wide uppercase transition-all shadow-lg shadow-cyber-blue/20">
                            Login
                        </button>
                        <button onclick="handleSignUp()" class="w-full py-2.5 rounded-xl border border-gray-300 dark:border-white/20 hover:bg-white/50 dark:hover:bg-white/10 text-gray-700 dark:text-gray-300 text-sm font-bold tracking-wide uppercase transition-all">
                            Sign Up
                        </button>
                    </div>
                </div>
            </div>
        </div>
    `;

    // Inject to body
    document.body.insertAdjacentHTML('beforeend', modalHtml);
}

window.closeAuthModal = function() {
    const modal = document.getElementById('supabaseAuthModal');
    if (modal) {
        modal.classList.add('hidden');
        modal.classList.remove('flex');
    }
}

async function handleSignIn() {
    const email = document.getElementById('authEmailInput').value;
    const password = document.getElementById('authPasswordInput').value;
    const errorMsg = document.getElementById('authErrorMsg');
    
    if (!email || !password) {
        errorMsg.textContent = "Email and Password are required.";
        errorMsg.classList.remove('hidden');
        return;
    }
    errorMsg.classList.add('hidden');

    if (!supabaseClient) {
        errorMsg.textContent = "Supabase client not initialized.";
        errorMsg.classList.remove('hidden');
        return;
    }

    const { data, error } = await supabaseClient.auth.signInWithPassword({
        email: email,
        password: password,
    });

    if (error) {
        errorMsg.textContent = error.message;
        errorMsg.classList.remove('hidden');
    } else {
        closeAuthModal();
        if(typeof setStatus === 'function') setStatus("Successfully logged in!", "success");
    }
}

async function handleSignUp() {
    const email = document.getElementById('authEmailInput').value;
    const password = document.getElementById('authPasswordInput').value;
    const errorMsg = document.getElementById('authErrorMsg');
    
    if (!email || !password) {
        errorMsg.textContent = "Email and Password are required.";
        errorMsg.classList.remove('hidden');
        return;
    }
    errorMsg.classList.add('hidden');

    if (!supabaseClient) {
        errorMsg.textContent = "Supabase client not initialized.";
        errorMsg.classList.remove('hidden');
        return;
    }

    const { data, error } = await supabaseClient.auth.signUp({
        email: email,
        password: password,
    });

    if (error) {
        errorMsg.textContent = error.message;
        errorMsg.classList.remove('hidden');
    } else {
        if (data.session) {
            // Auto login
            closeAuthModal();
            if(typeof setStatus === 'function') setStatus("Successfully signed up!", "success");
        } else {
            errorMsg.textContent = "Please check your email for a confirmation link.";
            errorMsg.classList.remove('hidden');
        }
    }
}

async function signOut() {
    if (!supabaseClient) return;
    const { error } = await supabaseClient.auth.signOut();
    if (error) {
        console.error("Sign Out Error:", error.message);
    }
}

function updateAuthUI() {
    const loginBtn = document.getElementById('loginBtn');
    const loginBtnMobile = document.getElementById('loginBtnMobile');
    const userProfile = document.getElementById('userProfile');
    const userProfileMobile = document.getElementById('userProfileMobile');
    const userEmail = document.getElementById('userEmail');
    
    if (currentUser) {
        if (loginBtn) loginBtn.classList.add('hidden');
        if (loginBtnMobile) loginBtnMobile.classList.add('hidden');
        if (userProfile) {
            userProfile.classList.remove('hidden');
            userProfile.classList.add('flex');
        }
        if (userProfileMobile) {
            userProfileMobile.classList.remove('hidden');
            userProfileMobile.classList.add('flex');
        }
        if (userEmail) userEmail.textContent = currentUser.email;
    } else {
        if (loginBtn) loginBtn.classList.remove('hidden');
        if (loginBtnMobile) loginBtnMobile.classList.remove('hidden');
        if (userProfile) {
            userProfile.classList.add('hidden');
            userProfile.classList.remove('flex');
        }
        if (userProfileMobile) {
            userProfileMobile.classList.add('hidden');
            userProfileMobile.classList.remove('flex');
        }
    }
}

// Watchlist Sync Functions
async function syncWatchlistsFromSupabase() {
    if (!supabaseClient || !currentUser) return;
    
    try {
        const { data, error } = await supabaseClient
            .from('user_watchlists')
            .select('data')
            .eq('user_id', currentUser.id)
            .single();
            
        if (error && error.code !== 'PGRST116') { // PGRST116 is "No rows found"
            console.error("Error fetching watchlists:", error);
            return;
        }
        
        if (data && data.data) {
            // Overwrite global watchlists with DB version
            watchlists = data.data;
            if (watchlists.length > 0) {
                activeWatchlistId = watchlists[0].id;
            }
            if (typeof updateWlSidebar === 'function') updateWlSidebar();
            if (typeof renderWatchlist === 'function') renderWatchlist();
            
            // Also update local storage cache
            localStorage.setItem('ra_watchlists', JSON.stringify(watchlists));
        } else {
            // No data in DB yet, let's sync local -> DB
            pushWatchlistsToSupabase();
        }
    } catch (e) {
        console.error("Sync error:", e);
    }
}

async function pushWatchlistsToSupabase() {
    if (!supabaseClient || !currentUser) return;
    
    try {
        const { data, error } = await supabaseClient
            .from('user_watchlists')
            .upsert({ 
                user_id: currentUser.id, 
                data: watchlists,
                updated_at: new Date().toISOString()
            }, { onConflict: 'user_id' });
            
        if (error) {
            console.error("Error saving watchlists to DB:", error);
        }
    } catch (e) {
        console.error("Save error:", e);
    }
}

function loadLocalWatchlists() {
    try {
        const saved = localStorage.getItem('ra_watchlists');
        if (saved) {
            watchlists = JSON.parse(saved);
        } else {
            watchlists = [{ id: 'wl_default', name: 'My Watchlist', symbols: [] }];
        }
        if (watchlists.length > 0) {
            activeWatchlistId = watchlists[0].id;
        }
    } catch (e) {
        watchlists = [{ id: 'wl_default', name: 'My Watchlist', symbols: [] }];
        activeWatchlistId = 'wl_default';
    }
}

// Hook into DOM loaded to init auth
document.addEventListener('DOMContentLoaded', initAuth);
