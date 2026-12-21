
/* =========================================================
   READORA - ADMIN SETTINGS
   File: js/admin/settings.js

   Features:
   - Load store settings
   - Update store information
   - Update contact details
   - Update currency
   - Update book preview settings
   - Update website availability
   - Save settings securely through Supabase

   Database table expected: store_settings

   IMPORTANT:
   Never store payment gateway secrets or service-role
   keys in this frontend settings table.
========================================================= */

(function () {
    "use strict";

    const supabase = window.READORA?.getSupabase?.();
    const Utils = window.READORA_UTILS || {};

    const TABLE = "store_settings";

    const state = {
        settings: null,
        loading: false,
        saving: false
    };

    const SELECTORS = {
        form: "#settingsForm",

        storeName: [
            "#storeName",
            "[name='store_name']"
        ],

        storeEmail: [
            "#storeEmail",
            "[name='store_email']"
        ],

        storePhone: [
            "#storePhone",
            "[name='store_phone']"
        ],

        storeDescription: [
            "#storeDescription",
            "[name='store_description']"
        ],

        currency: [
            "#storeCurrency",
            "[name='currency']"
        ],

        previewPages: [
            "#previewPages",
            "[name='preview_pages']"
        ],

        maintenance: [
            "#maintenanceMode",
            "[name='maintenance_mode']"
        ],

        websiteEnabled: [
            "#websiteEnabled",
            "[name='website_enabled']"
        ],

        saveButton: [
            "#saveSettings",
            "[type='submit']"
        ],

        loader: [
            "#settingsLoader",
            "[data-settings-loader]"
        ]
    };

    /* -----------------------------------------------------
       HELPERS
    ----------------------------------------------------- */

    function getElement(selectors) {
        for (const selector of selectors) {
            const element = document.querySelector(selector);

            if (element) return element;
        }

        return null;
    }

    function showToast(message, type = "info") {
        if (Utils.showToast) {
            Utils.showToast(message, type);
        } else {
            console.log(
                `[READORA ${type.toUpperCase()}] ${message}`
            );
        }
    }

    function setLoading(value) {
        state.loading = value;

        const loader = getElement(SELECTORS.loader);

        if (loader) {
            loader.hidden = !value;
        }
    }

    function setSaving(value) {
        state.saving = value;

        const button = getElement(SELECTORS.saveButton);

        if (button) {
            button.disabled = value;
            button.textContent = value
                ? "Saving..."
                : "Save Settings";
        }
    }

    function getValue(selectors, fallback = "") {
        const element = getElement(selectors);

        return element ? element.value : fallback;
    }

    function setValue(selectors, value) {
        const element = getElement(selectors);

        if (element) {
            element.value = value ?? "";
        }
    }

    function getChecked(selectors, fallback = false) {
        const element = getElement(selectors);

        return element
            ? element.checked
            : fallback;
    }

    function setChecked(selectors, value) {
        const element = getElement(selectors);

        if (element) {
            element.checked = Boolean(value);
        }
    }

    function normalizeBoolean(value, fallback = false) {
        if (typeof value === "boolean") {
            return value;
        }

        return fallback;
    }

    /* -----------------------------------------------------
       LOAD SETTINGS
    ----------------------------------------------------- */

    async function loadSettings() {
        if (!supabase) {
            showToast(
                "Supabase connection nahi mili.",
                "error"
            );

            return;
        }

        setLoading(true);

        try {
            const { data, error } = await supabase
                .from(TABLE)
                .select("*")
                .limit(1)
                .maybeSingle();

            if (error) {
                throw error;
            }

            state.settings = data || {};

            populateForm(state.settings);

        } catch (error) {
            console.error(
                "READORA: Settings load error:",
                error
            );

            showToast(
                "Settings load nahi ho paayi. Table aur RLS policies check karein.",
                "error"
            );

        } finally {
            setLoading(false);
        }
    }

    /* -----------------------------------------------------
       POPULATE FORM
    ----------------------------------------------------- */

    function populateForm(settings) {
        setValue(
            SELECTORS.storeName,
            settings.store_name || "READORA"
        );

        setValue(
            SELECTORS.storeEmail,
            settings.store_email || ""
        );

        setValue(
            SELECTORS.storePhone,
            settings.store_phone || ""
        );

        setValue(
            SELECTORS.storeDescription,
            settings.store_description || ""
        );

        setValue(
            SELECTORS.currency,
            settings.currency || "INR"
        );

        setValue(
            SELECTORS.previewPages,
            settings.preview_pages ?? 5
        );

        setChecked(
            SELECTORS.maintenance,
            normalizeBoolean(
                settings.maintenance_mode,
                false
            )
        );

        setChecked(
            SELECTORS.websiteEnabled,
            normalizeBoolean(
                settings.website_enabled,
                true
            )
        );
    }

    /* -----------------------------------------------------
       COLLECT FORM DATA
    ----------------------------------------------------- */

    function collectSettings() {
        const storeName = getValue(
            SELECTORS.storeName
        ).trim();

        const storeEmail = getValue(
            SELECTORS.storeEmail
        ).trim();

        const storePhone = getValue(
            SELECTORS.storePhone
        ).trim();

        const storeDescription = getValue(
            SELECTORS.storeDescription
        ).trim();

        const currency = getValue(
            SELECTORS.currency,
            "INR"
        );

        const previewPages = Number(
            getValue(SELECTORS.previewPages, "5")
        );

        const maintenanceMode = getChecked(
            SELECTORS.maintenance,
            false
        );

        const websiteEnabled = getChecked(
            SELECTORS.websiteEnabled,
            true
        );

        return {
            store_name: storeName,
            store_email: storeEmail,
            store_phone: storePhone,
            store_description: storeDescription,
            currency,
            preview_pages: previewPages,
            maintenance_mode: maintenanceMode,
            website_enabled: websiteEnabled,
            updated_at: new Date().toISOString()
        };
    }

    /* -----------------------------------------------------
       VALIDATE SETTINGS
    ----------------------------------------------------- */

    function validateSettings(settings) {
        if (!settings.store_name) {
            return "Store name required hai.";
        }

        if (
            settings.store_email &&
            !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(
                settings.store_email
            )
        ) {
            return "Valid store email enter karein.";
        }

        if (
            !Number.isInteger(settings.preview_pages) ||
            settings.preview_pages !== 5
        ) {
            return "Free preview exactly 5 pages ka hona chahiye.";
        }

        const allowedCurrencies = [
            "INR",
            "USD",
            "EUR",
            "GBP"
        ];

        if (!allowedCurrencies.includes(settings.currency)) {
            return "Selected currency supported nahi hai.";
        }

        return null;
    }

    /* -----------------------------------------------------
       SAVE SETTINGS
    ----------------------------------------------------- */

    async function saveSettings(event) {
        if (event) {
            event.preventDefault();
        }

        if (!supabase) {
            showToast(
                "Supabase connection nahi mili.",
                "error"
            );

            return;
        }

        if (state.saving) return;

        const settings = collectSettings();

        const validationError = validateSettings(settings);

        if (validationError) {
            showToast(validationError, "error");
            return;
        }

        setSaving(true);

        try {
            /*
             * Check whether a settings record exists.
             */

            const { data: existing, error: readError } =
                await supabase
                    .from(TABLE)
                    .select("id")
                    .limit(1)
                    .maybeSingle();

            if (readError) {
                throw readError;
            }

            let result;

            if (existing?.id) {
                result = await supabase
                    .from(TABLE)
                    .update(settings)
                    .eq("id", existing.id)
                    .select()
                    .single();

            } else {
                result = await supabase
                    .from(TABLE)
                    .insert(settings)
                    .select()
                    .single();
            }

            if (result.error) {
                throw result.error;
            }

            state.settings = result.data;

            showToast(
                "Settings successfully save ho gayi hain.",
                "success"
            );

        } catch (error) {
            console.error(
                "READORA: Settings save error:",
                error
            );

            showToast(
                error.message ||
                "Settings save nahi ho paayi.",
                "error"
            );

        } finally {
            setSaving(false);
        }
    }

    /* -----------------------------------------------------
       RESET FORM
    ----------------------------------------------------- */

    function resetSettings() {
        if (!state.settings) {
            loadSettings();
            return;
        }

        populateForm(state.settings);

        showToast(
            "Changes reset kar diye gaye hain.",
            "info"
        );
    }

    /* -----------------------------------------------------
       EVENT LISTENERS
    ----------------------------------------------------- */

    function attachEvents() {
        const form = getElement(SELECTORS.form);

        if (form) {
            form.addEventListener(
                "submit",
                saveSettings
            );
        }

        const resetButton = document.querySelector(
            "#resetSettings"
        );

        resetButton?.addEventListener(
            "click",
            resetSettings
        );
    }

    /* -----------------------------------------------------
       INITIALIZE
    ----------------------------------------------------- */

    async function init() {
        attachEvents();
        await loadSettings();
    }

    /* -----------------------------------------------------
       PUBLIC API
    ----------------------------------------------------- */

    window.READORA_SETTINGS = {
        init,
        loadSettings,
        saveSettings,
        resetSettings,

        getSettings() {
            return state.settings
                ? { ...state.settings }
                : null;
        }
    };

    document.addEventListener(
        "DOMContentLoaded",
        init
    );

})();
