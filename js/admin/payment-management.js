
/* =========================================================
   READORA - ADMIN PAYMENT MANAGEMENT
   File: js/admin/payment-management.js

   Features:
   - Fetch payment records
   - Display payment information
   - Search by payment/order/customer
   - Filter by payment status
   - Filter by gateway
   - Filter by date
   - Payment statistics
   - View payment details

   SECURITY:
   - No manual payment-success action.
   - Payment status must come from verified backend
     processing or a verified payment webhook.
========================================================= */

(function () {
    "use strict";

    const supabase = window.READORA?.getSupabase?.();
    const Utils = window.READORA_UTILS || {};

    const state = {
        payments: [],
        filteredPayments: [],
        loading: false
    };

    const SELECTORS = {
        search: [
            "#paymentSearch",
            "#paymentsSearch",
            "[data-payment-search]"
        ],

        status: [
            "#paymentStatusFilter",
            "#statusFilter",
            "[data-payment-status]"
        ],

        gateway: [
            "#paymentGatewayFilter",
            "#gatewayFilter",
            "[data-payment-gateway]"
        ],

        dateFrom: [
            "#paymentDateFrom",
            "#dateFrom",
            "[data-date-from]"
        ],

        dateTo: [
            "#paymentDateTo",
            "#dateTo",
            "[data-date-to]"
        ],

        table: [
            "#paymentsTableBody",
            "#paymentsList",
            "[data-payments-table]"
        ],

        loader: [
            "#paymentsLoader",
            "#paymentsLoading",
            "[data-payments-loader]"
        ],

        refresh: [
            "#refreshPayments",
            "#refreshBtn",
            "[data-refresh-payments]"
        ],

        total: [
            "#totalPayments",
            "[data-total-payments]"
        ],

        successful: [
            "#successfulPayments",
            "#paidPayments",
            "[data-successful-payments]"
        ],

        pending: [
            "#pendingPayments",
            "[data-pending-payments]"
        ],

        failed: [
            "#failedPayments",
            "[data-failed-payments]"
        ],

        revenue: [
            "#totalPaymentRevenue",
            "#paymentRevenue",
            "[data-payment-revenue]"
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

        const parsed = new Date(date);

        if (Number.isNaN(parsed.getTime())) {
            return "—";
        }

        return parsed.toLocaleString("en-IN", {
            day: "2-digit",
            month: "short",
            year: "numeric",
            hour: "2-digit",
            minute: "2-digit"
        });
    }

    function normalize(value) {
        return String(value || "")
            .trim()
            .toLowerCase();
    }

    function normalizeStatus(status) {
        return normalize(status || "pending");
    }

    function getStatusClass(status) {
        const value = normalizeStatus(status);

        const allowed = [
            "success",
            "successful",
            "paid",
            "captured",
            "pending",
            "created",
            "processing",
            "failed",
            "cancelled",
            "canceled",
            "refunded"
        ];

        return allowed.includes(value) ? value : "unknown";
    }

    function getStatusLabel(status) {
        const value = normalizeStatus(status);

        const labels = {
            success: "Successful",
            successful: "Successful",
            paid: "Paid",
            captured: "Captured",
            pending: "Pending",
            created: "Created",
            processing: "Processing",
            failed: "Failed",
            cancelled: "Cancelled",
            canceled: "Cancelled",
            refunded: "Refunded"
        };

        return labels[value] || "Unknown";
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

    function setLoading(loading) {
        state.loading = loading;

        const loader = getElement(SELECTORS.loader);
        const refresh = getElement(SELECTORS.refresh);

        if (loader) {
            loader.hidden = !loading;
        }

        if (refresh) {
            refresh.disabled = loading;
        }
    }

    /* -----------------------------------------------------
       FETCH PAYMENTS
    ----------------------------------------------------- */

    async function fetchPayments() {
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
                .from("payments")
                .select(`
                    id,
                    order_id,
                    user_id,
                    gateway,
                    gateway_order_id,
                    gateway_payment_id,
                    amount,
                    currency,
                    status,
                    payment_method,
                    created_at,
                    updated_at,
                    orders (
                        order_number,
                        total_amount,
                        status,
                        created_at
                    ),
                    profiles (
                        full_name,
                        email
                    )
                `)
                .order("created_at", {
                    ascending: false
                });

            if (error) {
                throw error;
            }

            state.payments = Array.isArray(data)
                ? data
                : [];

            applyFilters();

        } catch (error) {
            console.error(
                "READORA: Payments fetch error:",
                error
            );

            showToast(
                "Payments load nahi ho paaye. Database columns aur RLS policies check karein.",
                "error"
            );

            const table = getElement(SELECTORS.table);

            if (table) {
                table.innerHTML = `
                    <tr>
                        <td colspan="8">
                            Payments load nahi ho paaye.
                            <button
                                type="button"
                                id="retryPayments"
                            >
                                Retry
                            </button>
                        </td>
                    </tr>
                `;

                document
                    .querySelector("#retryPayments")
                    ?.addEventListener("click", fetchPayments);
            }

        } finally {
            setLoading(false);
        }
    }

    /* -----------------------------------------------------
       RELATION HELPERS
    ----------------------------------------------------- */

    function getProfile(payment) {
        return Array.isArray(payment.profiles)
            ? payment.profiles[0]
            : payment.profiles;
    }

    function getOrder(payment) {
        return Array.isArray(payment.orders)
            ? payment.orders[0]
            : payment.orders;
    }

    function getCustomer(payment) {
        const profile = getProfile(payment);

        return {
            name: profile?.full_name || "Unknown Customer",
            email: profile?.email || "Email unavailable"
        };
    }

    function getOrderNumber(payment) {
        const order = getOrder(payment);

        return (
            order?.order_number ||
            payment.order_id ||
            "—"
        );
    }

    /* -----------------------------------------------------
       SUCCESSFUL PAYMENT CHECK
    ----------------------------------------------------- */

    function isSuccessful(payment) {
        return [
            "success",
            "successful",
            "paid",
            "captured"
        ].includes(normalizeStatus(payment.status));
    }

    /* -----------------------------------------------------
       STATISTICS
    ----------------------------------------------------- */

    function updateStatistics() {
        const payments = state.payments;

        const total = payments.length;

        const successful = payments.filter(
            isSuccessful
        ).length;

        const pending = payments.filter(payment =>
            [
                "pending",
                "created",
                "processing"
            ].includes(normalizeStatus(payment.status))
        ).length;

        const failed = payments.filter(payment =>
            normalizeStatus(payment.status) === "failed"
        ).length;

        const revenue = payments
            .filter(isSuccessful)
            .reduce((sum, payment) => {
                return sum + Number(payment.amount || 0);
            }, 0);

        const totalElement = getElement(SELECTORS.total);
        const successfulElement = getElement(
            SELECTORS.successful
        );

        const pendingElement = getElement(
            SELECTORS.pending
        );

        const failedElement = getElement(
            SELECTORS.failed
        );

        const revenueElement = getElement(
            SELECTORS.revenue
        );

        if (totalElement) {
            totalElement.textContent = total;
        }

        if (successfulElement) {
            successfulElement.textContent = successful;
        }

        if (pendingElement) {
            pendingElement.textContent = pending;
        }

        if (failedElement) {
            failedElement.textContent = failed;
        }

        if (revenueElement) {
            revenueElement.textContent = formatCurrency(
                revenue,
                "INR"
            );
        }
    }

    /* -----------------------------------------------------
       RENDER PAYMENTS
    ----------------------------------------------------- */

    function renderPayments() {
        const table = getElement(SELECTORS.table);

        if (!table) {
            console.warn(
                "READORA: Payments table element not found."
            );

            return;
        }

        const payments = state.filteredPayments;

        if (!payments.length) {
            table.innerHTML = `
                <tr>
                    <td colspan="8" class="empty-state">
                        No payment records found.
                    </td>
                </tr>
            `;

            return;
        }

        table.innerHTML = payments.map(payment => {
            const customer = getCustomer(payment);
            const status = normalizeStatus(payment.status);

            const gateway =
                payment.gateway || "Unknown";

            const transactionId =
                payment.gateway_payment_id || "—";

            const orderNumber = getOrderNumber(payment);

            return `
                <tr>
                    <td>
                        <strong>
                            #${escapeHTML(payment.id)}
                        </strong>
                    </td>

                    <td>
                        <strong>
                            #${escapeHTML(orderNumber)}
                        </strong>
                    </td>

                    <td>
                        <div class="payment-customer">
                            <strong>
                                ${escapeHTML(customer.name)}
                            </strong>

                            <small>
                                ${escapeHTML(customer.email)}
                            </small>
                        </div>
                    </td>

                    <td>
                        <strong>
                            ${escapeHTML(
                                formatCurrency(
                                    payment.amount,
                                    payment.currency
                                )
                            )}
                        </strong>
                    </td>

                    <td>
                        ${escapeHTML(gateway)}
                    </td>

                    <td>
                        <span class="status-badge status-${getStatusClass(status)}">
                            ${escapeHTML(
                                getStatusLabel(status)
                            )}
                        </span>
                    </td>

                    <td>
                        ${escapeHTML(
                            formatDate(payment.created_at)
                        )}
                    </td>

                    <td>
                        <button
                            type="button"
                            class="btn btn-sm btn-primary view-payment-btn"
                            data-payment-id="${escapeHTML(payment.id)}"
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
       PAYMENT DETAILS MODAL
    ----------------------------------------------------- */

    function showPaymentDetails(paymentId) {
        const payment = state.payments.find(item =>
            String(item.id) === String(paymentId)
        );

        if (!payment) {
            showToast("Payment record nahi mila.", "error");
            return;
        }

        const customer = getCustomer(payment);
        const orderNumber = getOrderNumber(payment);

        const existingModal = document.querySelector(
            "#readoraPaymentModal"
        );

        existingModal?.remove();

        const modal = document.createElement("div");

        modal.id = "readoraPaymentModal";
        modal.className = "payment-modal-overlay";

        const details = [
            {
                label: "Payment ID",
                value: payment.id
            },
            {
                label: "Order Number",
                value: orderNumber
            },
            {
                label: "Customer Name",
                value: customer.name
            },
            {
                label: "Customer Email",
                value: customer.email
            },
            {
                label: "Amount",
                value: formatCurrency(
                    payment.amount,
                    payment.currency
                )
            },
            {
                label: "Gateway",
                value: payment.gateway || "—"
            },
            {
                label: "Payment Method",
                value: payment.payment_method || "—"
            },
            {
                label: "Gateway Order ID",
                value: payment.gateway_order_id || "—"
            },
            {
                label: "Gateway Payment ID",
                value: payment.gateway_payment_id || "—"
            },
            {
                label: "Payment Status",
                value: getStatusLabel(payment.status)
            },
            {
                label: "Created At",
                value: formatDate(payment.created_at)
            },
            {
                label: "Updated At",
                value: formatDate(payment.updated_at)
            }
        ];

        const detailRows = details.map(detail => `
            <div class="payment-detail-row">
                <span>${escapeHTML(detail.label)}</span>

                <strong>
                    ${escapeHTML(detail.value)}
                </strong>
            </div>
        `).join("");

        modal.innerHTML = `
            <div
                class="payment-modal"
                role="dialog"
                aria-modal="true"
                aria-labelledby="paymentModalTitle"
            >
                <div class="payment-modal-header">
                    <h2 id="paymentModalTitle">
                        Payment Details
                    </h2>

                    <button
                        type="button"
                        id="closePaymentModal"
                        aria-label="Close"
                    >
                        &times;
                    </button>
                </div>

                <div class="payment-modal-body">
                    ${detailRows}

                    <p class="payment-security-note">
                        Payment records are read-only in this
                        dashboard. Payment status must be updated
                        through verified server-side processing.
                    </p>
                </div>
            </div>
        `;

        document.body.appendChild(modal);
        document.body.style.overflow = "hidden";

        function closeModal() {
            modal.remove();
            document.body.style.overflow = "";

            document.removeEventListener(
                "keydown",
                handleKeydown
            );
        }

        function handleKeydown(event) {
            if (event.key === "Escape") {
                closeModal();
            }
        }

        modal.querySelector("#closePaymentModal")
            ?.addEventListener("click", closeModal);

        modal.addEventListener("click", event => {
            if (event.target === modal) {
                closeModal();
            }
        });

        document.addEventListener(
            "keydown",
            handleKeydown
        );
    }

    /* -----------------------------------------------------
       VIEW BUTTON EVENTS
    ----------------------------------------------------- */

    function attachViewButtons() {
        document.querySelectorAll(".view-payment-btn")
            .forEach(button => {
                button.addEventListener("click", () => {
                    showPaymentDetails(
                        button.dataset.paymentId
                    );
                });
            });
    }

    /* -----------------------------------------------------
       FILTERS
    ----------------------------------------------------- */

    function applyFilters() {
        const searchElement = getElement(SELECTORS.search);
        const statusElement = getElement(SELECTORS.status);
        const gatewayElement = getElement(SELECTORS.gateway);

        const fromElement = getElement(SELECTORS.dateFrom);
        const toElement = getElement(SELECTORS.dateTo);

        const search = normalize(searchElement?.value);

        const selectedStatus = normalize(
            statusElement?.value || "all"
        );

        const selectedGateway = normalize(
            gatewayElement?.value || "all"
        );

        const dateFrom = fromElement?.value || "";
        const dateTo = toElement?.value || "";

        state.filteredPayments = state.payments.filter(
            payment => {
                const customer = getCustomer(payment);

                const orderNumber = String(
                    getOrderNumber(payment)
                ).toLowerCase();

                const transactionId = String(
                    payment.gateway_payment_id || ""
                ).toLowerCase();

                const paymentId = String(
                    payment.id || ""
                ).toLowerCase();

                const gateway = normalize(payment.gateway);
                const status = normalizeStatus(payment.status);

                const matchesSearch =
                    !search ||
                    paymentId.includes(search) ||
                    orderNumber.includes(search) ||
                    transactionId.includes(search) ||
                    customer.name.toLowerCase().includes(search) ||
                    customer.email.toLowerCase().includes(search);

                const matchesStatus =
                    !selectedStatus ||
                    selectedStatus === "all" ||
                    status === selectedStatus;

                const matchesGateway =
                    !selectedGateway ||
                    selectedGateway === "all" ||
                    gateway === selectedGateway;

                const paymentDate = payment.created_at
                    ? new Date(payment.created_at)
                    : null;

                let matchesFrom = true;
                let matchesTo = true;

                if (dateFrom && paymentDate) {
                    const startDate = new Date(
                        `${dateFrom}T00:00:00`
                    );

                    matchesFrom = paymentDate >= startDate;
                }

                if (dateTo && paymentDate) {
                    const endDate = new Date(
                        `${dateTo}T23:59:59.999`
                    );

                    matchesTo = paymentDate <= endDate;
                }

                return (
                    matchesSearch &&
                    matchesStatus &&
                    matchesGateway &&
                    matchesFrom &&
                    matchesTo
                );
            }
        );

        renderPayments();
        updateStatistics();
    }

    /* -----------------------------------------------------
       EVENTS
    ----------------------------------------------------- */

    function attachEvents() {
        getElement(SELECTORS.search)
            ?.addEventListener("input", applyFilters);

        getElement(SELECTORS.status)
            ?.addEventListener("change", applyFilters);

        getElement(SELECTORS.gateway)
            ?.addEventListener("change", applyFilters);

        getElement(SELECTORS.dateFrom)
            ?.addEventListener("change", applyFilters);

        getElement(SELECTORS.dateTo)
            ?.addEventListener("change", applyFilters);

        getElement(SELECTORS.refresh)
            ?.addEventListener("click", fetchPayments);
    }

    /* -----------------------------------------------------
       INITIALIZE
    ----------------------------------------------------- */

    async function init() {
        attachEvents();
        await fetchPayments();
    }

    /* -----------------------------------------------------
       PUBLIC API
    ----------------------------------------------------- */

    window.READORA_PAYMENT_MANAGEMENT = {
        init,
        fetchPayments,
        applyFilters,
        renderPayments,
        showPaymentDetails,

        getPayments() {
            return [...state.payments];
        },

        getFilteredPayments() {
            return [...state.filteredPayments];
        }
    };

    document.addEventListener(
        "DOMContentLoaded",
        init
    );

})();
