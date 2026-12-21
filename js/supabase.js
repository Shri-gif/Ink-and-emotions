
/* =========================================
   READORA - SUPABASE CONNECTION
   File: js/supabase.js
========================================= */

/*
  IMPORTANT:

  1. Supabase URL aur public anon/publishable key
     apne Supabase project se copy karein.

  2. Service Role Key kabhi bhi is file mein
     ya kisi frontend JavaScript file mein na daalein.

  3. Payment gateway secret keys bhi frontend
     mein kabhi expose na karein.
*/

(function () {
    "use strict";

    // Prevent duplicate initialization
    if (window.READORA_SUPABASE_INITIALIZED) {
        return;
    }

    window.READORA_SUPABASE_INITIALIZED = true;

    // -------------------------------------
    // SUPABASE CONFIGURATION
    // -------------------------------------

    const SUPABASE_URL = "https://ifbcvtqhpeowrqgdhtvm.supabase.co/rest/v1/";

    const SUPABASE_ANON_KEY = "sb_publishable_MR8BliG_GaLAomaEOeesog_TRONZzcX";

    // -------------------------------------
    // CONFIGURATION VALIDATION
    // -------------------------------------

    function validateConfiguration() {
        if (
            !SUPABASE_URL ||
            SUPABASE_URL === "https://ifbcvtqhpeowrqgdhtvm.supabase.co/rest/v1/"
        ) {
            console.error(
                "READORA: Please configure your Supabase project URL."
            );

            return false;
        }

        if (
            !SUPABASE_ANON_KEY ||
            SUPABASE_ANON_KEY === "sb_publishable_MR8BliG_GaLAomaEOeesog_TRONZzcX"
        ) {
            console.error(
                "READORA: Please configure your Supabase public key."
            );

            return false;
        }

        return true;
    }

    // -------------------------------------
    // INITIALIZE SUPABASE
    // -------------------------------------

    if (!validateConfiguration()) {
        window.supabaseClient = null;
        window.READORA_SUPABASE_READY = false;
        return;
    }

    if (!window.supabase || !window.supabase.createClient) {
        console.error(
            "READORA: Supabase JavaScript library is not loaded. " +
            "Load Supabase JS v2 CDN before supabase.js."
        );

        window.supabaseClient = null;
        window.READORA_SUPABASE_READY = false;
        return;
    }

    try {
        window.supabaseClient = window.supabase.createClient(
            SUPABASE_URL,
            SUPABASE_ANON_KEY,
            {
                auth: {
                    autoRefreshToken: true,
                    persistSession: true,
                    detectSessionInUrl: true,
                    storage: window.localStorage
                },

                global: {
                    headers: {
                        "x-application-name": "READORA"
                    }
                }
            }
        );

        window.READORA_SUPABASE_READY = true;

        console.info(
            "READORA: Supabase initialized successfully."
        );

    } catch (error) {
        window.supabaseClient = null;
        window.READORA_SUPABASE_READY = false;

        console.error(
            "READORA: Supabase initialization failed:",
            error
        );
    }

    // -------------------------------------
    // GLOBAL SUPABASE HELPERS
    // -------------------------------------

    window.READORA = window.READORA || {};

    window.READORA.getSupabase = function () {
        if (
            !window.READORA_SUPABASE_READY ||
            !window.supabaseClient
        ) {
            throw new Error(
                "Supabase is not configured. Check js/supabase.js."
            );
        }

        return window.supabaseClient;
    };

    window.READORA.isSupabaseReady = function () {
        return Boolean(
            window.READORA_SUPABASE_READY &&
            window.supabaseClient
        );
    };

    // -------------------------------------
    // GET CURRENT USER
    // -------------------------------------

    window.READORA.getCurrentUser = async function () {
        const client = window.READORA.getSupabase();

        const { data, error } = await client.auth.getUser();

        if (error) {
            throw error;
        }

        return data.user || null;
    };

    // -------------------------------------
    // GET CURRENT SESSION
    // -------------------------------------

    window.READORA.getSession = async function () {
        const client = window.READORA.getSupabase();

        const { data, error } = await client.auth.getSession();

        if (error) {
            throw error;
        }

        return data.session || null;
    };

    // -------------------------------------
    // AUTH STATE LISTENER
    // -------------------------------------

    window.READORA.onAuthStateChange = function (callback) {
        const client = window.READORA.getSupabase();

        if (typeof callback !== "function") {
            throw new Error(
                "Auth state callback must be a function."
            );
        }

        const {
            data: { subscription }
        } = client.auth.onAuthStateChange(
            (event, session) => {
                callback(event, session);
            }
        );

        return subscription;
    };

})();
