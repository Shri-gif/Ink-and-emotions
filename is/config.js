
/* =====================================================
   READORA - WEBSITE CONFIGURATION
   File: js/config.js
===================================================== */

window.READORA_CONFIG = {

    // Website Details
    brandName: "READORA",
    tagline: "Stories Worth Keeping.",
    websiteName: "READORA Digital Library",

    // Website URL
    siteUrl: window.location.origin,

    // Contact Details
    supportEmail: "support@readora.com",
    supportPhone: "",

    // Currency Settings
    currency: "INR",
    currencySymbol: "₹",
    currencyLocale: "en-IN",

    // Book Settings
    freePreviewPages: 5,
    defaultBookCover: "assets/images/default-book.png",

    // Supabase Storage Buckets
    storage: {
        covers: "book-covers",
        previews: "book-previews",
        purchasedBooks: "purchased-books"
    },

    // Payment Settings
    payment: {
        defaultGateway: "razorpay",
        currency: "INR"
    },

    // Pagination
    booksPerPage: 12,
    ordersPerPage: 20,
    customersPerPage: 20,

    // Website Routes
    routes: {
        home: "index.html",
        books: "books.html",
        login: "login.html",
        register: "register.html",
        library: "my-library.html",
        about: "about.html",
        contact: "contact.html"
    },

    // Admin Routes
    adminRoutes: {
        dashboard: "dashboard.html",
        books: "books.html",
        customers: "customers.html",
        orders: "orders.html",
        payments: "payments.html",
        settings: "settings.html"
    }

};


/* =====================================================
   COMMON HELPER FUNCTIONS
===================================================== */

window.READORA_UTILS = {

    // Format amount in Indian currency
    formatCurrency(amount) {

        const value = Number(amount);

        if (!Number.isFinite(value)) {
            return "₹0.00";
        }

        return new Intl.NumberFormat(
            window.READORA_CONFIG.currencyLocale,
            {
                style: "currency",
                currency: window.READORA_CONFIG.currency,
                minimumFractionDigits: 2,
                maximumFractionDigits: 2
            }
        ).format(value);
    },


    // Format date
    formatDate(date) {

        if (!date) return "—";

        const parsedDate = new Date(date);

        if (Number.isNaN(parsedDate.getTime())) {
            return "—";
        }

        return new Intl.DateTimeFormat("en-IN", {
            day: "2-digit",
            month: "short",
            year: "numeric"
        }).format(parsedDate);
    },


    // Format date and time
    formatDateTime(date) {

        if (!date) return "—";

        const parsedDate = new Date(date);

        if (Number.isNaN(parsedDate.getTime())) {
            return "—";
        }

        return new Intl.DateTimeFormat("en-IN", {
            day: "2-digit",
            month: "short",
            year: "numeric",
            hour: "2-digit",
            minute: "2-digit"
        }).format(parsedDate);
    },


    // Get URL parameter
    getQueryParam(name) {

        const params = new URLSearchParams(
            window.location.search
        );

        return params.get(name);
    },


    // Escape HTML to prevent unsafe HTML injection
    escapeHTML(value) {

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
    },


    // Generate a unique reference
    generateReference(prefix = "READORA") {

        const timestamp = Date.now().toString(36).toUpperCase();

        const random = Math.random()
            .toString(36)
            .substring(2, 8)
            .toUpperCase();

        return `${prefix}-${timestamp}-${random}`;
    },


    // Validate email
    isValidEmail(email) {

        return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(
            String(email || "").trim()
        );
    },


    // Validate phone number
    isValidPhone(phone) {

        const cleaned = String(phone || "")
            .replace(/\D/g, "");

        return cleaned.length >= 10 &&
               cleaned.length <= 15;
    },


    // Show notification
    showToast(message, type = "info") {

        let toast = document.getElementById(
            "readoraToast"
        );

        if (!toast) {

            toast = document.createElement("div");

            toast.id = "readoraToast";

            toast.style.cssText = `
                position: fixed;
                bottom: 25px;
                right: 25px;
                max-width: 90%;
                padding: 14px 20px;
                background: #171717;
                color: #ffffff;
                border-radius: 10px;
                font-size: 14px;
                z-index: 99999;
                box-shadow: 0 8px 25px rgba(0,0,0,0.2);
                transition: opacity 0.2s ease;
            `;

            document.body.appendChild(toast);
        }

        const colors = {
            success: "#18794e",
            error: "#b42318",
            warning: "#9a6700",
            info: "#171717"
        };

        toast.style.background =
            colors[type] || colors.info;

        toast.textContent = message;

        toast.style.opacity = "1";

        clearTimeout(toast.hideTimer);

        toast.hideTimer = setTimeout(() => {
            toast.style.opacity = "0";
        }, 3000);
    },


    // Safe redirect
    redirect(url) {

        if (!url || typeof url !== "string") {
            return;
        }

        window.location.href = url;
    }

};


/* =====================================================
   CONFIGURATION READY
===================================================== */

console.log("READORA configuration loaded successfully.");
