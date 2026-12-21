
/* =====================================================
   READORA - ADMIN DASHBOARD
   File: js/admin/dashboard.js
   ===================================================== */

(function () {
    "use strict";

    const Dashboard = {

        client: null,

        init: async function () {
            this.client = window.READORA?.getSupabase?.();

            if (!this.client) {
                console.error("Supabase client unavailable.");
                return;
            }

            const isAdmin = await this.checkAdmin();

            if (!isAdmin) return;

            await this.loadDashboard();
            this.bindEvents();
        },

        checkAdmin: async function () {
            const auth = window.READORA_ADMIN_AUTH;

            if (!auth || !auth.adminProfile) {
                console.error("Admin authentication required.");
                return false;
            }

            return true;
        },

        loadDashboard: async function () {
            this.setLoading(true);

            try {
                const results = await Promise.all([
                    this.getRevenue(),
                    this.getPurchaseCount(),
                    this.getBookCount(),
                    this.getCustomerCount(),
                    this.getPaymentStats(),
                    this.getRecentOrders(),
                    this.getBestSellingBooks()
                ]);

                this.renderRevenue(results[0]);
                this.renderPurchaseCount(results[1]);
                this.renderBookCount(results[2]);
                this.renderCustomerCount(results[3]);
                this.renderPaymentStats(results[4]);
                this.renderRecentOrders(results[5]);
                this.renderBestSellingBooks(results[6]);

                this.renderDashboardDate();

            } catch (error) {
                console.error("Dashboard loading error:", error);
                this.showError("Dashboard data load nahi ho paaya.");
            } finally {
                this.setLoading(false);
            }
        },

        getRevenue: async function () {
            const { data, error } = await this.client
                .from("payments")
                .select("amount, created_at, status")
                .eq("status", "success");

            if (error) throw error;

            const payments = data || [];

            const now = new Date();

            const today = new Date(
                now.getFullYear(),
                now.getMonth(),
                now.getDate()
            );

            const monthStart = new Date(
                now.getFullYear(),
                now.getMonth(),
                1
            );

            let total = 0;
            let daily = 0;
            let monthly = 0;

            payments.forEach(payment => {
                const amount = Number(payment.amount || 0);
                const date = new Date(payment.created_at);

                total += amount;

                if (date >= today) {
                    daily += amount;
                }

                if (date >= monthStart) {
                    monthly += amount;
                }
            });

            return {
                total,
                daily,
                monthly
            };
        },

        getPurchaseCount: async function () {
            const { count, error } = await this.client
                .from("orders")
                .select("id", {
                    count: "exact",
                    head: true
                })
                .eq("status", "paid");

            if (error) throw error;

            return count || 0;
        },

        getBookCount: async function () {
            const { count, error } = await this.client
                .from("books")
                .select("id", {
                    count: "exact",
                    head: true
                });

            if (error) throw error;

            return count || 0;
        },

        getCustomerCount: async function () {
            const { count, error } = await this.client
                .from("profiles")
                .select("id", {
                    count: "exact",
                    head: true
                });

            if (error) throw error;

            return count || 0;
        },

        getPaymentStats: async function () {
            const { data, error } = await this.client
                .from("payments")
                .select("status, amount");

            if (error) throw error;

            const stats = {
                success: 0,
                pending: 0,
                failed: 0
            };

            (data || []).forEach(payment => {
                const status = String(
                    payment.status || ""
                ).toLowerCase();

                if (Object.prototype.hasOwnProperty.call(stats, status)) {
                    stats[status] += 1;
                }
            });

            return stats;
        },

        getRecentOrders: async function () {
            const { data, error } = await this.client
                .from("orders")
                .select(`
                    id,
                    order_number,
                    total_amount,
                    currency,
                    status,
                    created_at,
                    profiles (
                        full_name,
                        email
                    )
                `)
                .order("created_at", {
                    ascending: false
                })
                .limit(8);

            if (error) throw error;

            return data || [];
        },

        getBestSellingBooks: async function () {
            const { data, error } = await this.client
                .from("order_items")
                .select(`
                    book_id,
                    quantity,
                    books (
                        id,
                        title,
                        cover_url
                    ),
                    orders!inner (
                        status
                    )
                `)
                .eq("orders.status", "paid");

            if (error) throw error;

            const sales = {};

            (data || []).forEach(item => {
                if (!item.book_id) return;

                if (!sales[item.book_id]) {
                    sales[item.book_id] = {
                        title: item.books?.title || "Unknown Book",
                        cover: item.books?.cover_url || "",
                        quantity: 0
                    };
                }

                sales[item.book_id].quantity += Number(
                    item.quantity || 1
                );
            });

            return Object.values(sales)
                .sort((a, b) => b.quantity - a.quantity)
                .slice(0, 5);
        },

        renderRevenue: function (data) {
            this.setText("#totalEarnings", this.currency(data.total));
            this.setText("#dailyRevenue", this.currency(data.daily));
            this.setText("#monthlyRevenue", this.currency(data.monthly));
        },

        renderPurchaseCount: function (count) {
            this.setText("#totalPurchases", count);
        },

        renderBookCount: function (count) {
            this.setText("#totalBooks", count);
        },

        renderCustomerCount: function (count) {
            this.setText("#totalCustomers", count);
        },

        renderPaymentStats: function (stats) {
            this.setText("#successfulPayments", stats.success);
            this.setText("#pendingPayments", stats.pending);
            this.setText("#failedPayments", stats.failed);
        },

        renderRecentOrders: function (orders) {
            const container = document.querySelector(
                "#recentOrders"
            );

            if (!container) return;

            if (!orders.length) {
                container.innerHTML =
                    '<tr><td colspan="5">No orders available.</td></tr>';
                return;
            }

            container.innerHTML = orders.map(order => {
                const customer = order.profiles || {};

                return `
                    <tr>
                        <td>${this.escape(order.order_number || order.id)}</td>
                        <td>${this.escape(customer.full_name || "Customer")}</td>
                        <td>${this.currency(
                            order.total_amount,
                            order.currency
                        )}</td>
                        <td>
                            <span class="status-badge status-${this.escape(order.status)}">
                                ${this.escape(order.status || "pending")}
                            </span>
                        </td>
                        <td>${this.date(order.created_at)}</td>
                    </tr>
                `;
            }).join("");
        },

        renderBestSellingBooks: function (books) {
            const container = document.querySelector(
                "#bestSellingBooks"
            );

            if (!container) return;

            if (!books.length) {
                container.innerHTML =
                    "<p>No sales data available.</p>";
                return;
            }

            container.innerHTML = books.map((book, index) => `
                <div class="best-selling-item">
                    <span class="book-rank">${index + 1}</span>

                    ${
                        book.cover
                            ? `<img src="${this.escape(book.cover)}"
                                    alt="${this.escape(book.title)}">`
                            : ""
                    }

                    <div class="best-selling-info">
                        <strong>${this.escape(book.title)}</strong>
                        <span>${book.quantity} sold</span>
                    </div>
                </div>
            `).join("");
        },

        renderDashboardDate: function () {
            const element = document.querySelector(
                "#dashboardDate"
            );

            if (!element) return;

            element.textContent = new Date().toLocaleDateString(
                "en-IN",
                {
                    weekday: "long",
                    day: "numeric",
                    month: "long",
                    year: "numeric"
                }
            );
        },

        bindEvents: function () {
            const refreshButton = document.querySelector(
                "#refreshDashboard"
            );

            if (refreshButton) {
                refreshButton.addEventListener("click", () => {
                    this.loadDashboard();
                });
            }
        },

        setText: function (selector, value) {
            const element = document.querySelector(selector);

            if (element) {
                element.textContent = value;
            }
        },

        currency: function (amount, currency = "INR") {
            return new Intl.NumberFormat("en-IN", {
                style: "currency",
                currency: currency || "INR"
            }).format(Number(amount || 0));
        },

        date: function (value) {
            if (!value) return "-";

            return new Date(value).toLocaleDateString("en-IN", {
                day: "2-digit",
                month: "short",
                year: "numeric"
            });
        },

        escape: function (value) {
            return String(value ?? "").replace(
                /[&<>"']/g,
                char => ({
                    "&": "&amp;",
                    "<": "&lt;",
                    ">": "&gt;",
                    '"': "&quot;",
                    "'": "&#039;"
                })[char]
            );
        },

        setLoading: function (loading) {
            const loader = document.querySelector(
                "#dashboardLoader"
            );

            if (loader) {
                loader.hidden = !loading;
            }
        },

        showError: function (message) {
            if (window.READORA_UTILS?.showToast) {
                window.READORA_UTILS.showToast(message, "error");
            } else {
                console.error(message);
            }
        }
    };

    window.READORA_ADMIN_DASHBOARD = Dashboard;

    document.addEventListener("DOMContentLoaded", function () {
        Dashboard.init();
    });

})();
