
/* =====================================================
   READORA - ADMIN AUTHENTICATION
   File: js/admin/admin-auth.js
   ===================================================== */

(function () {
    "use strict";

    const AdminAuth = {

        client: null,
        currentUser: null,
        adminProfile: null,

        LOGIN_PAGE: "login.html",
        DASHBOARD_PAGE: "dashboard.html",

        init: async function () {
            this.client = window.READORA?.getSupabase?.();

            if (!this.client) {
                console.error("READORA Supabase client unavailable.");
                this.showError("Database connection unavailable.");
                return false;
            }

            const page = window.location.pathname
                .split("/")
                .pop()
                .toLowerCase();

            if (page === "login.html") {
                this.bindLoginForm();
                await this.checkExistingSession();
                return true;
            }

            if (page === "index.html" || page === "") {
                await this.checkAdminAndRedirect();
                return true;
            }

            await this.requireAdmin();

            return true;
        },

        getClient: function () {
            if (!this.client) {
                this.client = window.READORA?.getSupabase?.();
            }

            if (!this.client) {
                throw new Error("Supabase client unavailable.");
            }

            return this.client;
        },

        getLoginURL: function () {
            return window.location.pathname.includes("/admin/")
                ? "login.html"
                : "admin/login.html";
        },

        getDashboardURL: function () {
            return window.location.pathname.includes("/admin/")
                ? "dashboard.html"
                : "admin/dashboard.html";
        },

        async getAdminProfile: async function (userId) {
            const client = this.getClient();

            const { data, error } = await client
                .from("admin_users")
                .select("user_id, role, is_active")
                .eq("user_id", userId)
                .maybeSingle();

            if (error) {
                throw error;
            }

            if (!data || data.is_active !== true) {
                return null;
            }

            return data;
        },

        async checkExistingSession: async function () {
            try {
                const client = this.getClient();

                const {
                    data: { user },
                    error
                } = await client.auth.getUser();

                if (error || !user) return false;

                const admin = await this.getAdminProfile(user.id);

                if (!admin) return false;

                this.currentUser = user;
                this.adminProfile = admin;

                window.location.replace(this.DASHBOARD_PAGE);

                return true;

            } catch (error) {
                console.error("Admin session check:", error);
                return false;
            }
        },

        async checkAdminAndRedirect: async function () {
            try {
                const client = this.getClient();

                const {
                    data: { user }
                } = await client.auth.getUser();

                if (!user) {
                    window.location.replace(this.LOGIN_PAGE);
                    return false;
                }

                const admin = await this.getAdminProfile(user.id);

                if (!admin) {
                    await client.auth.signOut();
                    window.location.replace(this.LOGIN_PAGE);
                    return false;
                }

                this.currentUser = user;
                this.adminProfile = admin;

                window.location.replace(this.DASHBOARD_PAGE);

                return true;

            } catch (error) {
                console.error("Admin redirect error:", error);
                window.location.replace(this.LOGIN_PAGE);
                return false;
            }
        },

        async requireAdmin: async function () {
            try {
                const client = this.getClient();

                const {
                    data: { user },
                    error
                } = await client.auth.getUser();

                if (error || !user) {
                    window.location.replace(this.LOGIN_PAGE);
                    return false;
                }

                const admin = await this.getAdminProfile(user.id);

                if (!admin) {
                    await client.auth.signOut();
                    window.location.replace(this.LOGIN_PAGE);
                    return false;
                }

                this.currentUser = user;
                this.adminProfile = admin;

                this.updateAdminName();

                document.documentElement.classList.add(
                    "admin-authenticated"
                );

                return true;

            } catch (error) {
                console.error("Admin authorization error:", error);

                window.location.replace(this.LOGIN_PAGE);

                return false;
            }
        },

        bindLoginForm: function () {
            const form = document.querySelector("#adminLoginForm");

            if (!form) return;

            form.addEventListener("submit", async (event) => {
                event.preventDefault();

                await this.login(form);
            });

            const toggle = document.querySelector(
                "#toggleAdminPassword"
            );

            const password = document.querySelector(
                "#adminPassword"
            );

            if (toggle && password) {
                toggle.addEventListener("click", () => {
                    password.type =
                        password.type === "password"
                            ? "text"
                            : "password";
                });
            }
        },

        async login: async function (form) {
            const button = form.querySelector(
                'button[type="submit"]'
            );

            const email = (
                form.querySelector("#adminEmail")?.value || ""
            ).trim();

            const password = (
                form.querySelector("#adminPassword")?.value || ""
            );

            if (!email || !password) {
                this.showError("Email aur password enter karein.");
                return;
            }

            this.setLoading(button, true);

            try {
                const client = this.getClient();

                const { data, error } = await client.auth.signInWithPassword({
                    email: email,
                    password: password
                });

                if (error) throw error;

                const admin = await this.getAdminProfile(
                    data.user.id
                );

                if (!admin) {
                    await client.auth.signOut();

                    throw new Error(
                        "Aapke account ko admin permission nahi mili hai."
                    );
                }

                this.currentUser = data.user;
                this.adminProfile = admin;

                window.location.replace(this.DASHBOARD_PAGE);

            } catch (error) {
                console.error("Admin login error:", error);

                this.showError(
                    error.message || "Admin login failed."
                );

                this.setLoading(button, false);
            }
        },

        async logout: async function () {
            try {
                const client = this.getClient();

                const { error } = await client.auth.signOut();

                if (error) throw error;

                this.currentUser = null;
                this.adminProfile = null;

                window.location.replace(this.LOGIN_PAGE);

            } catch (error) {
                console.error("Admin logout error:", error);
                this.showError("Logout nahi ho paaya.");
            }
        },

        updateAdminName: function () {
            const name = this.currentUser?.user_metadata?.full_name ||
                this.currentUser?.email ||
                "Administrator";

            document.querySelectorAll("[data-admin-name]").forEach(
                element => {
                    element.textContent = name;
                }
            );

            document.querySelectorAll("[data-admin-role]").forEach(
                element => {
                    element.textContent =
                        this.adminProfile?.role || "admin";
                }
            );
        },

        setLoading: function (button, loading) {
            if (!button) return;

            if (loading) {
                button.dataset.originalText = button.textContent;
                button.disabled = true;
                button.textContent = "Please wait...";
            } else {
                button.disabled = false;
                button.textContent =
                    button.dataset.originalText || "Login";
            }
        },

        showError: function (message) {
            if (window.READORA_UTILS?.showToast) {
                window.READORA_UTILS.showToast(message, "error");
                return;
            }

            const errorBox = document.querySelector(
                "#adminLoginError, #adminError"
            );

            if (errorBox) {
                errorBox.textContent = message;
                errorBox.hidden = false;
            } else {
                alert(message);
            }
        }
    };

    window.READORA_ADMIN_AUTH = AdminAuth;

    document.addEventListener("DOMContentLoaded", function () {
        AdminAuth.init();
    });

})();
