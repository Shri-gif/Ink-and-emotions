
/* =====================================================
   READORA - ADMIN CUSTOMER MANAGEMENT
   File: js/admin/customer-management.js
   ===================================================== */

(function () {
    "use strict";

    const CustomerManagement = {

        client: null,
        customers: [],
        searchTerm: "",

        init: async function () {
            this.client = window.READORA?.getSupabase?.();

            if (!this.client) {
                console.error("Supabase client unavailable.");
                return;
            }

            if (!window.READORA_ADMIN_AUTH?.adminProfile) {
                console.error("Admin authentication required.");
                return;
            }

            this.bindEvents();
            await this.loadCustomers();
        },

        async loadCustomers() {
            this.setLoading(true);

            try {
                const { data, error } = await this.client
                    .from("profiles")
                    .select(`
                        id,
                        full_name,
                        email,
                        phone,
                        created_at
                    `)
                    .order("created_at", {
                        ascending: false
                    });

                if (error) throw error;

                this.customers = data || [];

                await this.loadPurchaseCounts();

                this.renderCustomers();
                this.renderStats();

            } catch (error) {
                console.error("Customer loading error:", error);

                this.showMessage(
                    error.message || "Customers load nahi ho paaye.",
                    "error"
                );

            } finally {
                this.setLoading(false);
            }
        },

        async loadPurchaseCounts() {
            const customerIds = this.customers.map(
                customer => customer.id
            );

            if (!customerIds.length) return;

            const { data, error } = await this.client
                .from("orders")
                .select("user_id")
                .eq("status", "paid")
                .in("user_id", customerIds);

            if (error) throw error;

            const counts = {};

            (data || []).forEach(order => {
                counts[order.user_id] =
                    (counts[order.user_id] || 0) + 1;
            });

            this.customers = this.customers.map(customer => ({
                ...customer,
                purchaseCount: counts[customer.id] || 0
            }));
        },

        renderCustomers() {
            const container = document.querySelector(
                "#customersTableBody"
            );

            if (!container) return;

            const filtered = this.customers.filter(customer => {
                const search = this.searchTerm.toLowerCase();

                return (
                    !search ||
                    (customer.full_name || "")
                        .toLowerCase()
                        .includes(search) ||
                    (customer.email || "")
                        .toLowerCase()
                        .includes(search) ||
                    (customer.phone || "")
                        .toLowerCase()
                        .includes(search)
                );
            });

            if (!filtered.length) {
                container.innerHTML = `
                    <tr>
                        <td colspan="6">
                            No customers found.
                        </td>
                    </tr>
                `;
                return;
            }

            container.innerHTML = filtered.map(customer => `
                <tr>
                    <td>
                        <strong>
                            ${this.escape(customer.full_name || "Customer")}
                        </strong>
                    </td>

                    <td>
                        ${this.escape(customer.email || "-")}
                    </td>

                    <td>
                        ${this.escape(customer.phone || "-")}
                    </td>

                    <td>
                        ${customer.purchaseCount || 0}
                    </td>

                    <td>
                        ${this.formatDate(customer.created_at)}
                    </td>

                    <td>
                        <button
                            type="button"
                            class="btn btn-sm btn-secondary"
                            data-action="view"
                            data-id="${this.escape(customer.id)}"
                        >
                            View
                        </button>
                    </td>
                </tr>
            `).join("");
        },

        renderStats() {
            const total = this.customers.length;

            const activeCustomers = this.customers.filter(
                customer => customer.purchaseCount > 0
            ).length;

            const newCustomers = this.customers.filter(customer => {
                if (!customer.created_at) return false;

                const created = new Date(customer.created_at);
                const today = new Date();

                return (
                    created.getMonth() === today.getMonth() &&
                    created.getFullYear() === today.getFullYear()
                );
            }).length;

            this.setText("#totalCustomers", total);
            this.setText("#activeCustomers", activeCustomers);
            this.setText("#newCustomers", newCustomers);
        },

        bindEvents() {
            const search = document.querySelector(
                "#customerSearch"
            );

            if (search) {
                search.addEventListener("input", event => {
                    this.searchTerm = event.target.value.trim();
                    this.renderCustomers();
                });
            }

            const table = document.querySelector(
                "#customersTableBody"
            );

            if (table) {
                table.addEventListener("click", event => {
                    const button = event.target.closest(
                        "button[data-action]"
                    );

                    if (!button) return;

                    if (button.dataset.action === "view") {
                        this.viewCustomer(button.dataset.id);
                    }
                });
            }

            const refresh = document.querySelector(
                "#refreshCustomers"
            );

            if (refresh) {
                refresh.addEventListener("click", () => {
                    this.loadCustomers();
                });
            }
        },

        async viewCustomer(customerId) {
            const customer = this.customers.find(
                item => item.id === customerId
            );

            if (!customer) return;

            try {
                const { data, error } = await this.client
                    .from("orders")
                    .select(`
                        id,
                        order_number,
                        total_amount,
                        currency,
                        status,
                        created_at
                    `)
                    .eq("user_id", customerId)
                    .order("created_at", {
                        ascending: false
                    });

                if (error) throw error;

                const orders = data || [];

                const orderSummary = orders.length
                    ? orders.map(order => `
                        <div class="customer-detail-order">
                            <strong>
                                ${this.escape(
                                    order.order_number || order.id
                                )}
                            </strong>

                            <span>
                                ${this.currency(
                                    order.total_amount,
                                    order.currency
                                )}
                            </span>

                            <small>
                                ${this.escape(order.status || "pending")}
                                · ${this.formatDate(order.created_at)}
                            </small>
                        </div>
                    `).join("")
                    : "<p>No orders found.</p>";

                const modal = document.querySelector(
                    "#customerDetailsModal"
                );

                const content = document.querySelector(
                    "#customerDetailsContent"
                );

                if (!modal || !content) {
                    this.showMessage(
                        "Customer details: " +
                        customer.full_name +
                        " | Orders: " +
                        orders.length,
                        "info"
                    );
                    return;
                }

                content.innerHTML = `
                    <h3>${this.escape(customer.full_name || "Customer")}</h3>

                    <p>
                        <strong>Email:</strong>
                        ${this.escape(customer.email || "-")}
                    </p>

                    <p>
                        <strong>Phone:</strong>
                        ${this.escape(customer.phone || "-")}
                    </p>

                    <p>
                        <strong>Joined:</strong>
                        ${this.formatDate(customer.created_at)}
                    </p>

                    <h4>Purchase History</h4>

                    ${orderSummary}
                `;

                modal.hidden = false;

            } catch (error) {
                console.error("Customer details error:", error);

                this.showMessage(
                    "Customer details load nahi ho paaye.",
                    "error"
                );
            }
        },

        setText(selector, value) {
            const element = document.querySelector(selector);

            if (element) {
                element.textContent = value;
            }
        },

        setLoading(loading) {
            const loader = document.querySelector(
                "#customersLoader"
            );

            if (loader) {
                loader.hidden = !loading;
            }
        },

        formatDate(value) {
            if (!value) return "-";

            return new Date(value).toLocaleDateString("en-IN", {
                day: "2-digit",
                month: "short",
                year: "numeric"
            });
        },

        currency(amount, currency = "INR") {
            return new Intl.NumberFormat("en-IN", {
                style: "currency",
                currency: currency || "INR"
            }).format(Number(amount || 0));
        },

        escape(value) {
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

        showMessage(message, type = "info") {
            if (window.READORA_UTILS?.showToast) {
                window.READORA_UTILS.showToast(message, type);
            } else {
                alert(message);
            }
        }
    };

    window.READORA_CUSTOMER_MANAGEMENT = CustomerManagement;

    document.addEventListener("DOMContentLoaded", function () {
        CustomerManagement.init();
    });

})();
