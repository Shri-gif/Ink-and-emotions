
/* =========================================================
   READORA - ADMIN ORDER MANAGEMENT
   File: js/admin/order-management.js

   Features:
   - Fetch all customer orders
   - Display customer and book details
   - Search orders
   - Filter by order status
   - Filter by date range
   - Order statistics
   - View complete order details
   - Safe HTML rendering

   IMPORTANT:
   Payments must only be marked successful after
   server-side gateway verification.
========================================================= */

(function () {
    "use strict";

    const supabase = window.READORA?.getSupabase?.();

    const Utils = window.READORA_UTILS || {};

    const state = {
        orders: [],
        filteredOrders: [],
        loading: false
    };

    const SELECTORS = {
        search: [
            "#orderSearch",
            "#ordersSearch",
            "[data-order-search]"
        ],

        status: [
            "#orderStatusFilter",
            "#statusFilter",
            "[data-order-status]"
        ],

        dateFrom: [
            "#orderDateFrom",
            "#dateFrom",
            "[data-date-from]"
        ],

        dateTo: [
            "#orderDateTo",
            "#dateTo",
            "[data-date-to]"
        ],

        table: [
            "#ordersTableBody",
            "#ordersList",
            "[data-orders-table]"
        ],

        loader: [
            "#ordersLoader",
            "#ordersLoading",
            "[data-orders-loader]"
        ],

        refresh: [
            "#refreshOrders",
            "#refreshBtn",
            "[data-refresh-orders]"
        ],

        total: [
            "#totalOrders",
            "[data-total-orders]"
        ],

        paid: [
            "#paidOrders",
            "[data-paid-orders]"
        ],

        pending: [
            "#pendingOrders",
            "[data-pending-orders]"
        ],

        cancelled: [
            "#cancelledOrders",
            "[data-cancelled-orders]"
        ]
    };

    /* -----------------------------------------------------
       BASIC HELPERS
    ----------------------------------------------------- */

    function getElement(selectors) {
        for (const selector of selectors) {
            const element = document.querySelector(selector);

            if (element) {
                return element;
            }
        }

        return null;
    }

    function escapeHTML(value) {
        if (Utils.escapeHTML) {
            return Utils.escapeHTML(value ?? "");
        }

        return String(value ?? "").replace(
            /[&<>"']/g,
            character => ({
                "&": "&amp;",
                "<": "&lt;",
                ">": "&gt;",
                '"': "&quot;",
                "'": "&#039;"
            })[character]
        );
    }

    function formatCurrency(amount, currency = "INR") {
        const value = Number(amount || 0);

        try {
            return new Intl.NumberFormat("en-IN", {
                style: "currency",
                currency: currency || "INR",
                maximumFractionDigits: 2
            }).format(value);
        } catch {
            return `₹${value.toFixed(2)}`;
        }
    }

    function formatDate(date) {
        if (!date) return "—";

        const parsedDate = new Date(date);

        if (Number.isNaN(parsedDate.getTime())) {
            return "—";
        }

        return parsedDate.toLocaleString("en-IN", {
            day: "2-digit",
            month: "short",
            year: "numeric",
            hour: "2-digit",
            minute: "2-digit"
        });
    }

    function normalizeStatus(status) {
        return String(status || "pending")
            .trim()
            .toLowerCase();
    }

    function getStatusClass(status) {
        const value = normalizeStatus(status);

        const allowed = [
            "pending",
            "paid",
            "completed",
            "success",
            "failed",
            "cancelled",
            "canceled",
            "refunded",
            "processing"
        ];

        return allowed.includes(value) ? value : "unknown";
    }

    function getStatusLabel(status) {
        const value = normalizeStatus(status);

        const labels = {
            pending: "Pending",
            paid: "Paid",
            completed: "Completed",
            success: "Successful",
            failed: "Failed",
            cancelled: "Cancelled",
            canceled: "Cancelled",
            refunded: "Refunded",
            processing: "Processing"
        };

        return labels[value] || "Unknown";
    }

    function showToast(message, type = "info") {
        if (Utils.showToast) {
            Utils.showToast(message, type);
            return;
        }

        console.log(`[READORA ${type.toUpperCase()}] ${message}`);
    }

    /* -----------------------------------------------------
       LOADING STATE
    ----------------------------------------------------- */

    function setLoading(loading) {
        state.loading = loading;

        const loader = getElement(SELECTORS.loader);

        if (loader) {
            loader.hidden = !loading;
        }

        const refreshButton = getElement(SELECTORS.refresh);

        if (refreshButton) {
            refreshButton.disabled = loading;
        }
    }

    /* -----------------------------------------------------
       FETCH ORDERS
    ----------------------------------------------------- */

    async function fetchOrders() {
        if (!supabase) {
            showToast(
                "Supabase connection nahi mili. Configuration check karein.",
                "error"
            );

            return;
        }

        setLoading(true);

        try {
            const { data, error } = await supabase
                .from("orders")
                .select(`
                    id,
                    order_number,
                    user_id,
                    total_amount,
                    currency,
                    status,
                    created_at,
                    profiles (
                        full_name,
                        email
                    ),
                    order_items (
                        id,
                        book_id,
                        quantity,
                        unit_price,
                        books (
                            title,
                            cover_url
                        )
                    )
                `)
                .order("created_at", {
                    ascending: false
                });

            if (error) {
                throw error;
            }

            state.orders = Array.isArray(data) ? data : [];

            applyFilters();

        } catch (error) {
            console.error("READORA: Orders fetch error:", error);

            showToast(
                "Orders load nahi ho paaye. Database permissions aur table structure check karein.",
                "error"
            );

            const table = getElement(SELECTORS.table);

            if (table) {
                table.innerHTML = `
                    <tr>
                        <td colspan="7">
                            Orders load nahi ho paaye.
                            <button type="button" id="retryOrders">
                                Retry
                            </button>
                        </td>
                    </tr>
                `;

                document
                    .querySelector("#retryOrders")
                    ?.addEventListener("click", fetchOrders);
            }

        } finally {
            setLoading(false);
        }
    }

    /* -----------------------------------------------------
       CUSTOMER DETAILS
    ----------------------------------------------------- */

    function getCustomer(order) {
        const profile = Array.isArray(order.profiles)
            ? order.profiles[0]
            : order.profiles;

        return {
            name: profile?.full_name || "Unknown Customer",
            email: profile?.email || "Email unavailable"
        };
    }

    /* -----------------------------------------------------
       ORDER ITEMS
    ----------------------------------------------------- */

    function getOrderItems(order) {
        return Array.isArray(order.order_items)
            ? order.order_items
            : [];
    }

    function getItemsSummary(order) {
        const items = getOrderItems(order);

        if (!items.length) {
            return "No items found";
        }

        const titles = items.map(item => {
            const book = Array.isArray(item.books)
                ? item.books[0]
                : item.books;

            return book?.title || "Book";
        });

        if (titles.length <= 2) {
            return titles.join(", ");
        }

        return `${titles[0]}, ${titles[1]} +${titles.length - 2} more`;
    }

    /* -----------------------------------------------------
       ORDER STATISTICS
    ----------------------------------------------------- */

    function updateStatistics() {
        const orders = state.orders;

        const paidStatuses = [
            "paid",
            "completed",
            "success"
        ];

        const pendingStatuses = [
            "pending",
            "processing"
        ];

        const cancelledStatuses = [
            "cancelled",
            "canceled"
        ];

        const total = orders.length;

        const paid = orders.filter(order =>
            paidStatuses.includes(normalizeStatus(order.status))
        ).length;

        const pending = orders.filter(order =>
            pendingStatuses.includes(normalizeStatus(order.status))
        ).length;

        const cancelled = orders.filter(order =>
            cancelledStatuses.includes(normalizeStatus(order.status))
        ).length;

        const totalElement = getElement(SELECTORS.total);
        const paidElement = getElement(SELECTORS.paid);
        const pendingElement = getElement(SELECTORS.pending);
        const cancelledElement = getElement(SELECTORS.cancelled);

        if (totalElement) totalElement.textContent = total;
        if (paidElement) paidElement.textContent = paid;
        if (pendingElement) pendingElement.textContent = pending;
        if (cancelledElement) cancelledElement.textContent = cancelled;
    }

    /* -----------------------------------------------------
       RENDER ORDERS
    ----------------------------------------------------- */

    function renderOrders() {
        const table = getElement(SELECTORS.table);

        if (!table) {
            console.warn(
                "READORA: Orders table element not found."
            );

            return;
        }

        const orders = state.filteredOrders;

        if (!orders.length) {
            table.innerHTML = `
                <tr>
                    <td colspan="7" class="empty-state">
                        No orders found.
                    </td>
                </tr>
            `;

            return;
        }

        table.innerHTML = orders.map(order => {
            const customer = getCustomer(order);

            const status = normalizeStatus(order.status);
            const statusClass = getStatusClass(status);

            const orderNumber =
                order.order_number || order.id;

            const itemsSummary = getItemsSummary(order);

            const currency = order.currency || "INR";

            return `
                <tr>
                    <td>
                        <strong>
                            #${escapeHTML(orderNumber)}
                        </strong>
                    </td>

                    <td>
                        <div class="order-customer">
                            <strong>
                                ${escapeHTML(customer.name)}
                            </strong>

                            <small>
                                ${escapeHTML(customer.email)}
                            </small>
                        </div>
                    </td>

                    <td>
                        ${escapeHTML(itemsSummary)}
                    </td>

                    <td>
                        <strong>
                            ${escapeHTML(
                                formatCurrency(
                                    order.total_amount,
                                    currency
                                )
                            )}
                        </strong>
                    </td>

                    <td>
                        <span class="status-badge status-${statusClass}">
                            ${escapeHTML(
                                getStatusLabel(status)
                            )}
                        </span>
                    </td>

                    <td>
                        ${escapeHTML(
                            formatDate(order.created_at)
                        )}
                    </td>

                    <td>
                        <button
                            type="button"
                            class="btn btn-sm btn-primary view-order-btn"
                            data-order-id="${escapeHTML(order.id)}"
                        >
                            View
                        </button>
                    </td>
                </tr>
            `;
        }).join("");

        attachViewButtons();
    }

    /* -----------------------------------------------------
       ORDER DETAILS
    ----------------------------------------------------- */

    function showOrderDetails(orderId) {
        const order = state.orders.find(item =>
            String(item.id) === String(orderId)
        );

        if (!order) {
            showToast("Order nahi mila.", "error");
            return;
        }

        const customer = getCustomer(order);
        const items = getOrderItems(order);

        const itemRows = items.map(item => {
            const book = Array.isArray(item.books)
                ? item.books[0]
                : item.books;

            const title = book?.title || "Unknown Book";

            const quantity = Number(item.quantity || 1);
            const price = Number(item.unit_price || 0);

            return `
                <tr>
                    <td>${escapeHTML(title)}</td>
                    <td>${quantity}</td>
                    <td>
                        ${escapeHTML(
                            formatCurrency(
                                price,
                                order.currency
                            )
                        )}
                    </td>
                    <td>
                        ${escapeHTML(
                            formatCurrency(
                                price * quantity,
                                order.currency
                            )
                        )}
                    </td>
                </tr>
            `;
        }).join("");

        const existingModal = document.querySelector(
            "#readoraOrderModal"
        );

        existingModal?.remove();

        const modal = document.createElement("div");

        modal.id = "readoraOrderModal";
        modal.className = "order-modal-overlay";

        modal.innerHTML = `
            <div
                class="order-modal"
                role="dialog"
                aria-modal="true"
                aria-labelledby="orderModalTitle"
            >
                <div class="order-modal-header">
                    <h2 id="orderModalTitle">
                        Order Details
                    </h2>

                    <button
                        type="button"
                        id="closeOrderModal"
                        aria-label="Close"
                    >
                        &times;
                    </button>
                </div>

                <div class="order-modal-body">

                    <div class="order-detail-grid">
                        <div>
                            <small>Order Number</small>
                            <strong>
                                #${escapeHTML(
                                    order.order_number || order.id
                                )}
                            </strong>
                        </div>

                        <div>
                            <small>Order Date</small>
                            <strong>
                                ${escapeHTML(
                                    formatDate(order.created_at)
                                )}
                            </strong>
                        </div>

                        <div>
                            <small>Customer</small>
                            <strong>
                                ${escapeHTML(customer.name)}
                            </strong>
                        </div>

                        <div>
                            <small>Email</small>
                            <strong>
                                ${escapeHTML(customer.email)}
                            </strong>
                        </div>

                        <div>
                            <small>Order Status</small>
                            <strong>
                                ${escapeHTML(
                                    getStatusLabel(order.status)
                                )}
                            </strong>
                        </div>

                        <div>
                            <small>Total Amount</small>
                            <strong>
                                ${escapeHTML(
                                    formatCurrency(
                                        order.total_amount,
                                        order.currency
                                    )
                                )}
                            </strong>
                        </div>
                    </div>

                    <h3>Purchased Books</h3>

                    <div class="order-items-table">
                        <table>
                            <thead>
                                <tr>
                                    <th>Book</th>
                                    <th>Qty</th>
                                    <th>Price</th>
                                    <th>Total</th>
                                </tr>
                            </thead>

                            <tbody>
                                ${
                                    itemRows ||
                                    `<tr>
                                        <td colspan="4">
                                            No items found.
                                        </td>
                                    </tr>`
                                }
                            </tbody>
                        </table>
                    </div>

                    <div class="order-grand-total">
                        <span>Grand Total</span>

                        <strong>
                            ${escapeHTML(
                                formatCurrency(
                                    order.total_amount,
                                    order.currency
                                )
                            )}
                        </strong>
                    </div>

                    <p class="order-security-note">
                        Payment status is controlled by verified
                        payment records. Orders cannot be manually
                        marked as paid from this screen.
                    </p>

                </div>
            </div>
        `;

        document.body.appendChild(modal);

        document.body.style.overflow = "hidden";

        function closeModal() {
            modal.remove();
            document.body.style.overflow = "";
            document.removeEventListener("keydown", handleKeydown);
        }

        function handleKeydown(event) {
            if (event.key === "Escape") {
                closeModal();
            }
        }

        modal.querySelector("#closeOrderModal")
            ?.addEventListener("click", closeModal);

        modal.addEventListener("click", event => {
            if (event.target === modal) {
                closeModal();
            }
        });

        document.addEventListener("keydown", handleKeydown);
    }

    /* -----------------------------------------------------
       VIEW BUTTON EVENTS
    ----------------------------------------------------- */

    function attachViewButtons() {
        document.querySelectorAll(".view-order-btn")
            .forEach(button => {
                button.addEventListener("click", () => {
                    showOrderDetails(button.dataset.orderId);
                });
            });
    }

    /* -----------------------------------------------------
       FILTERS
    ----------------------------------------------------- */

    function applyFilters() {
        const searchElement = getElement(SELECTORS.search);
        const statusElement = getElement(SELECTORS.status);

        const fromElement = getElement(SELECTORS.dateFrom);
        const toElement = getElement(SELECTORS.dateTo);

        const search = (
            searchElement?.value || ""
        ).trim().toLowerCase();

        const selectedStatus = (
            statusElement?.value || "all"
        ).toLowerCase();

        const dateFrom = fromElement?.value || "";
        const dateTo = toElement?.value || "";

        state.filteredOrders = state.orders.filter(order => {
            const customer = getCustomer(order);

            const orderNumber = String(
                order.order_number || order.id
            ).toLowerCase();

            const matchesSearch =
                !search ||
                orderNumber.includes(search) ||
                customer.name.toLowerCase().includes(search) ||
                customer.email.toLowerCase().includes(search);

            const status = normalizeStatus(order.status);

            const matchesStatus =
                !selectedStatus ||
                selectedStatus === "all" ||
                status === selectedStatus;

            const orderDate = order.created_at
                ? new Date(order.created_at)
                : null;

            let matchesFrom = true;
            let matchesTo = true;

            if (dateFrom && orderDate) {
                const startDate = new Date(
                    `${dateFrom}T00:00:00`
                );

                matchesFrom = orderDate >= startDate;
            }

            if (dateTo && orderDate) {
                const endDate = new Date(
                    `${dateTo}T23:59:59.999`
                );

                matchesTo = orderDate <= endDate;
            }

            return (
                matchesSearch &&
                matchesStatus &&
                matchesFrom &&
                matchesTo
            );
        });

        renderOrders();
        updateStatistics();
    }

    /* -----------------------------------------------------
       EVENT LISTENERS
    ----------------------------------------------------- */

    function attachEvents() {
        const search = getElement(SELECTORS.search);
        const status = getElement(SELECTORS.status);

        const dateFrom = getElement(SELECTORS.dateFrom);
        const dateTo = getElement(SELECTORS.dateTo);

        const refresh = getElement(SELECTORS.refresh);

        search?.addEventListener("input", applyFilters);
        status?.addEventListener("change", applyFilters);

        dateFrom?.addEventListener("change", applyFilters);
        dateTo?.addEventListener("change", applyFilters);

        refresh?.addEventListener("click", fetchOrders);
    }

    /* -----------------------------------------------------
       INITIALIZE
    ----------------------------------------------------- */

    async function init() {
        attachEvents();
        await fetchOrders();
    }

    /* -----------------------------------------------------
       PUBLIC API
    ----------------------------------------------------- */

    window.READORA_ORDER_MANAGEMENT = {
        init,
        fetchOrders,
        applyFilters,
        renderOrders,
        showOrderDetails,

        getOrders() {
            return [...state.orders];
        },

        getFilteredOrders() {
            return [...state.filteredOrders];
        }
    };

    document.addEventListener("DOMContentLoaded", () => {
        init();
    });

})();
