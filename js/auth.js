
/* =====================================================
   READORA - CUSTOMER AUTHENTICATION
   File: js/auth.js
===================================================== */

(function () {
    "use strict";

    const supabase = window.READORA?.getSupabase?.();

    const CONFIG = window.READORA_CONFIG || {};
    const UTILS = window.READORA_UTILS || {};

    if (!supabase) {
        console.error("READORA: Supabase client not available.");
        return;
    }

    /* =================================================
       COMMON HELPERS
    ================================================= */

    function showMessage(message, type = "info") {
        if (UTILS.showToast) {
            UTILS.showToast(message, type);
        } else {
            alert(message);
        }
    }

    function setButtonLoading(button, loading, loadingText = "Please wait...") {
        if (!button) return;

        if (loading) {
            button.dataset.originalText = button.textContent;
            button.disabled = true;
            button.textContent = loadingText;
        } else {
            button.disabled = false;
            button.textContent =
                button.dataset.originalText || "Submit";
        }
    }

    function getInputValue(id) {
        return document.getElementById(id)?.value?.trim() || "";
    }

    function getRedirectUrl(page) {
        return new URL(page, window.location.href).href;
    }

    /* =================================================
       CREATE / UPDATE CUSTOMER PROFILE
    ================================================= */

    async function createCustomerProfile(user, details = {}) {

        if (!user?.id) {
            throw new Error("Invalid user information.");
        }

        const profileData = {
            id: user.id,
            full_name:
                details.full_name ||
                user.user_metadata?.full_name ||
                "",
            email: user.email || "",
            phone:
                details.phone ||
                user.user_metadata?.phone ||
                "",
            updated_at: new Date().toISOString()
        };

        const { error } = await supabase
            .from("profiles")
            .upsert(profileData, {
                onConflict: "id"
            });

        if (error) {
            console.error("Profile creation error:", error);
            throw error;
        }

        return true;
    }

    /* =================================================
       CUSTOMER REGISTRATION
    ================================================= */

    async function registerCustomer(details, button = null) {

        const {
            fullName,
            email,
            phone,
            password
        } = details;

        if (!fullName || !email || !password) {
            showMessage("Please fill all required fields.", "error");
            return null;
        }

        if (!UTILS.isValidEmail?.(email)) {
            showMessage("Please enter a valid email address.", "error");
            return null;
        }

        if (password.length < 8) {
            showMessage("Password must contain at least 8 characters.", "error");
            return null;
        }

        setButtonLoading(button, true, "Creating account...");

        try {

            const { data, error } = await supabase.auth.signUp({
                email,
                password,
                options: {
                    data: {
                        full_name: fullName,
                        phone: phone || ""
                    },
                    emailRedirectTo: getRedirectUrl("login.html")
                }
            });

            if (error) throw error;

            if (data.user && data.session) {
                await createCustomerProfile(data.user, {
                    full_name: fullName,
                    phone
                });

                showMessage(
                    "Account created successfully!",
                    "success"
                );

                window.location.href = "my-library.html";

            } else if (data.user) {

                showMessage(
                    "Registration successful! Please verify your email before logging in.",
                    "success"
                );

                window.location.href = "login.html";

            }

            return data;

        } catch (error) {

            console.error("Registration error:", error);

            showMessage(
                error.message || "Registration failed.",
                "error"
            );

            return null;

        } finally {
            setButtonLoading(button, false);
        }
    }

    /* =================================================
       CUSTOMER LOGIN
    ================================================= */

    async function loginCustomer(email, password, button = null) {

        if (!email || !password) {
            showMessage("Enter your email and password.", "error");
            return null;
        }

        setButtonLoading(button, true, "Logging in...");

        try {

            const { data, error } =
                await supabase.auth.signInWithPassword({
                    email,
                    password
                });

            if (error) throw error;

            if (data.user) {

                showMessage("Login successful!", "success");

                const redirect = UTILS.getQueryParam?.("redirect");

                if (
                    redirect &&
                    redirect.startsWith("/") &&
                    !redirect.startsWith("//")
                ) {
                    window.location.href = redirect;
                } else {
                    window.location.href = "my-library.html";
                }
            }

            return data;

        } catch (error) {

            console.error("Login error:", error);

            showMessage(
                error.message || "Invalid email or password.",
                "error"
            );

            return null;

        } finally {
            setButtonLoading(button, false);
        }
    }

    /* =================================================
       CUSTOMER LOGOUT
    ================================================= */

    async function logoutCustomer() {

        try {

            const { error } = await supabase.auth.signOut();

            if (error) throw error;

            window.location.href = "index.html";

        } catch (error) {

            console.error("Logout error:", error);

            showMessage("Unable to logout. Please try again.", "error");
        }
    }

    /* =================================================
       FORGOT PASSWORD
    ================================================= */

    async function sendPasswordReset(email, button = null) {

        if (!email || !UTILS.isValidEmail?.(email)) {
            showMessage("Please enter a valid email address.", "error");
            return false;
        }

        setButtonLoading(button, true, "Sending link...");

        try {

            const { error } = await supabase.auth
                .resetPasswordForEmail(email, {
                    redirectTo: getRedirectUrl("reset-password.html")
                });

            if (error) throw error;

            showMessage(
                "Password reset link sent. Please check your email.",
                "success"
            );

            return true;

        } catch (error) {

            console.error("Password reset error:", error);

            showMessage(
                error.message || "Unable to send reset link.",
                "error"
            );

            return false;

        } finally {
            setButtonLoading(button, false);
        }
    }

    /* =================================================
       UPDATE PASSWORD
    ================================================= */

    async function updateCustomerPassword(password, button = null) {

        if (!password || password.length < 8) {
            showMessage(
                "Password must contain at least 8 characters.",
                "error"
            );
            return false;
        }

        setButtonLoading(button, true, "Updating password...");

        try {

            const { error } = await supabase.auth.updateUser({
                password
            });

            if (error) throw error;

            showMessage(
                "Password updated successfully.",
                "success"
            );

            window.location.href = "login.html";

            return true;

        } catch (error) {

            console.error("Password update error:", error);

            showMessage(
                error.message || "Unable to update password.",
                "error"
            );

            return false;

        } finally {
            setButtonLoading(button, false);
        }
    }

    /* =================================================
       GET CURRENT CUSTOMER
    ================================================= */

    async function getCurrentCustomer() {

        try {

            const { data, error } =
                await supabase.auth.getUser();

            if (error) throw error;

            return data.user || null;

        } catch (error) {

            console.error("Get customer error:", error);

            return null;
        }
    }

    /* =================================================
       REQUIRE LOGIN
    ================================================= */

    async function requireCustomerLogin() {

        const user = await getCurrentCustomer();

        if (!user) {

            const currentPage =
                window.location.pathname.split("/").pop();

            const redirect = encodeURIComponent(
                currentPage || "my-library.html"
            );

            window.location.href =
                `login.html?redirect=/${redirect}`;

            return null;
        }

        return user;
    }

    /* =================================================
       AUTH STATE LISTENER
    ================================================= */

    function listenToAuthChanges(callback) {

        return supabase.auth.onAuthStateChange(
            (event, session) => {

                if (typeof callback === "function") {
                    callback(event, session?.user || null);
                }

            }
        );
    }

    /* =================================================
       PASSWORD VISIBILITY
    ================================================= */

    function setupPasswordToggles() {

        document.querySelectorAll("[data-toggle-password]")
            .forEach(button => {

                button.addEventListener("click", function () {

                    const targetId =
                        this.getAttribute("data-toggle-password");

                    const input =
                        document.getElementById(targetId);

                    if (!input) return;

                    const isPassword =
                        input.type === "password";

                    input.type = isPassword ? "text" : "password";

                    this.textContent =
                        isPassword ? "Hide" : "Show";

                });

            });
    }

    /* =================================================
       LOGIN FORM
    ================================================= */

    function setupLoginForm() {

        const form = document.getElementById("loginForm");

        if (!form) return;

        form.addEventListener("submit", async function (event) {

            event.preventDefault();

            const email = getInputValue("email");
            const password =
                document.getElementById("password")?.value || "";

            const button = form.querySelector(
                'button[type="submit"]'
            );

            await loginCustomer(email, password, button);

        });

        const forgotButton =
            document.getElementById("forgotPassword");

        if (forgotButton) {

            forgotButton.addEventListener("click", async function () {

                const email = getInputValue("email");

                if (!email) {
                    showMessage(
                        "Enter your email first.",
                        "warning"
                    );
                    return;
                }

                await sendPasswordReset(email, this);

            });
        }
    }

    /* =================================================
       REGISTER FORM
    ================================================= */

    function setupRegisterForm() {

        const form = document.getElementById("registerForm");

        if (!form) return;

        form.addEventListener("submit", async function (event) {

            event.preventDefault();

            const fullName = getInputValue("fullName");
            const email = getInputValue("email");
            const phone = getInputValue("phone");

            const password =
                document.getElementById("password")?.value || "";

            const confirmPassword =
                document.getElementById("confirmPassword")?.value || "";

            const termsAccepted =
                document.getElementById("terms")?.checked;

            const button = form.querySelector(
                'button[type="submit"]'
            );

            if (password !== confirmPassword) {
                showMessage("Passwords do not match.", "error");
                return;
            }

            if (!termsAccepted) {
                showMessage(
                    "Please accept the Terms and Conditions.",
                    "warning"
                );
                return;
            }

            await registerCustomer({
                fullName,
                email,
                phone,
                password
            }, button);

        });
    }

    /* =================================================
       LOGOUT BUTTONS
    ================================================= */

    function setupLogoutButtons() {

        document.querySelectorAll("[data-logout]")
            .forEach(button => {

                button.addEventListener("click", function (event) {

                    event.preventDefault();

                    logoutCustomer();

                });

            });
    }

    /* =================================================
       INITIALIZE AUTHENTICATION
    ================================================= */

    function initializeAuth() {

        setupLoginForm();
        setupRegisterForm();
        setupPasswordToggles();
        setupLogoutButtons();

    }

    /* =================================================
       PUBLIC AUTH API
    ================================================= */

    window.READORA_AUTH = {

        register: registerCustomer,
        login: loginCustomer,
        logout: logoutCustomer,

        forgotPassword: sendPasswordReset,
        updatePassword: updateCustomerPassword,

        getCurrentUser: getCurrentCustomer,
        requireLogin: requireCustomerLogin,

        createProfile: createCustomerProfile,
        onAuthChange: listenToAuthChanges,

        initialize: initializeAuth

    };

    document.addEventListener(
        "DOMContentLoaded",
        initializeAuth
    );

})();
