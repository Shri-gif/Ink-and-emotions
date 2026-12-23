
/* =====================================================
   READORA - CHECKOUT MANAGEMENT
   File: js/checkout.js
   Version: Duplicate Order Fix
   ===================================================== */

(function () {
    "use strict";

    const Checkout = {
        client: null,
        book: null,
        user: null,
        orderId: null,
        isProcessing: false,

        elements: {},

        init() {
            this.cacheElements();
            this.bindEvents();
            this.loadCheckout();
        },

        cacheElements() {
            const ids = [
                "checkoutLoading",
                "checkoutError",
                "checkoutErrorText",
                "checkoutContent",
                "checkoutForm",
                "customerName",
                "customerEmail",
                "customerPhone",
                "checkoutBookCover",
                "checkoutBookTitle",
                "checkoutBookAuthor",
                "checkoutBookPrice",
                "checkoutDiscount",
                "checkoutTax",
                "checkoutTotal",
                "agreeTerms",
                "paymentMessage",
                "payNowBtn"
            ];

            ids.forEach(id => {
                this.elements[id] = document.getElementById(id);
            });
        },

        getElement(id) {
            return this.elements[id];
        },

        bindEvents() {
            const form = this.getElement("checkoutForm");

            if (form) {
                form.addEventListener("submit", event => {
                    event.preventDefault();
                    this.handlePayment();
                });
            }

            const terms = this.getElement("agreeTerms");

            if (terms) {
                terms.addEventListener("change", () => {
                    this.updateButtonState();
                });
            }
        },

        async loadCheckout() {
            try {
                this.showLoading();

                this.client = window.READORA?.getSupabase?.();

                if (!this.client) {
                    throw new Error("Supabase connection nahi mil raha.");
                }

                const {
                    data: { session },
                    error
                } = await this.client.auth.getSession();

                if (error || !session) {
                    window.location.href =
                        "login.html?redirect=checkout.html";
                    return;
                }

                this.user = session.user;

                const params = new URLSearchParams(
                    window.location.search
                );

                const bookId =
                    params.get("book_id") ||
                    params.get("bookId") ||
                    params.get("id");

                const requestedOrderId = params.get("order_id");

                if (requestedOrderId) {
                    await this.loadExistingOrder(requestedOrderId);
                } else if (bookId) {
                    await this.loadBook(bookId);
                    await this.findOrCreateOrder(bookId);
                } else {
                    throw new Error("Book ID ya Order ID nahi mila.");
                }

                this.fillCustomerDetails();
                this.showContent();

            } catch (error) {
                console.error("Checkout error:", error);
                this.showError(error.message);
            }
        },

        async loadBook(bookId) {
            const { data, error } = await this.client
                .from("books")
                .select("*")
                .eq("id", bookId)
                .eq("status", "published")
                .single();

            if (error || !data) {
                throw new Error("Book available nahi hai.");
            }

            this.book = data;
            this.displayBook();
        },

        async loadExistingOrder(orderId) {
            const { data: order, error } = await this.client
                .from("orders")
                .select("id,user_id,status")
                .eq("id", orderId)
                .eq("user_id", this.user.id)
                .maybeSingle();

            if (error || !order) {
                throw new Error("Order nahi mila.");
            }

            if (order.status !== "pending") {
                throw new Error("Ye order ab payment ke liye available nahi hai.");
            }

            const { data: items, error: itemError } = await this.client
                .from("order_items")
                .select("book_id,quantity")
                .eq("order_id", order.id);

            if (itemError || !items || items.length !== 1) {
                throw new Error("Order details valid nahi hain.");
            }

            if (Number(items[0].quantity) !== 1) {
                throw new Error("Invalid order quantity.");
            }

            this.orderId = order.id;

            await this.loadBook(items[0].book_id);

            this.updateOrderUrl();
        },

        async findOrCreateOrder(bookId) {
            /*
             * First check whether the customer already has
             * a pending order for this book.
             */

            const { data: existingOrders, error } = await this.client
                .from("orders")
                .select("id,status,order_items!inner(book_id)")
                .eq("user_id", this.user.id)
                .eq("status", "pending")
                .eq("order_items.book_id", bookId)
                .order("created_at", { ascending: false })
                .limit(1);

            if (error) {
                console.error("Existing order lookup:", error);
                throw new Error("Existing order check nahi ho paaya.");
            }

            if (existingOrders && existingOrders.length > 0) {
                this.orderId = existingOrders[0].id;
                this.updateOrderUrl();
                return;
            }

            await this.createOrder();
        },

        async createOrder() {
            const price = Number(this.book.price);

            if (!Number.isFinite(price) || price <= 0) {
                throw new Error("Invalid book price.");
            }

            const orderNumber =
                "RD-" +
                Date.now().toString() +
                "-" +
                Math.floor(Math.random() * 10000);

            const { data: order, error } = await this.client
                .from("orders")
                .insert({
                    order_number: orderNumber,
                    user_id: this.user.id,
                    total_amount: price,
                    currency: "INR",
                    status: "pending"
                })
                .select("id")
                .single();

            if (error || !order) {
                console.error("Order creation:", error);
                throw new Error("Order create nahi ho paaya.");
            }

            const { error: itemError } = await this.client
                .from("order_items")
                .insert({
                    order_id: order.id,
                    book_id: this.book.id,
                    quantity: 1,
                    unit_price: price
                });

            if (itemError) {
                console.error("Order item creation:", itemError);
                throw new Error("Order item save nahi ho paaya.");
            }

            this.orderId = order.id;
            this.updateOrderUrl();
        },

        updateOrderUrl() {
            if (!this.orderId) return;

            const url = new URL(window.location.href);

            url.searchParams.set("order_id", this.orderId);

            window.history.replaceState({}, "", url.toString());
        },

        displayBook() {
            const price = Number(this.book.price || 0);

            const title = this.getElement("checkoutBookTitle");
            const author = this.getElement("checkoutBookAuthor");
            const cover = this.getElement("checkoutBookCover");

            if (title) {
                title.textContent = this.book.title || "Untitled Book";
            }

            if (author) {
                author.textContent = this.book.author || "Unknown Author";
            }

            if (cover) {
                const image =
                    this.book.cover_image_url ||
                    this.book.cover_url ||
                    this.book.cover_image ||
                    "";

                if (image) {
                    cover.src = image;
                    cover.alt = this.book.title || "Book cover";
                }
            }

            [
                "checkoutBookPrice",
                "checkoutTotal"
            ].forEach(id => {
                const element = this.getElement(id);

                if (element) {
                    element.textContent = this.formatPrice(price);
                }
            });

            ["checkoutDiscount", "checkoutTax"].forEach(id => {
                const element = this.getElement(id);

                if (element) {
                    element.textContent = this.formatPrice(0);
                }
            });
        },

        fillCustomerDetails() {
            const metadata = this.user.user_metadata || {};

            const name = this.getElement("customerName");
            const email = this.getElement("customerEmail");

            if (name) {
                name.value =
                    metadata.full_name ||
                    metadata.name ||
                    "";
            }

            if (email) {
                email.value = this.user.email || "";
            }
        },

        async handlePayment() {
            if (this.isProcessing) return;

            if (!this.orderId) {
                this.showMessage("Order available nahi hai.");
                return;
            }

            const terms = this.getElement("agreeTerms");

            if (!terms?.checked) {
                this.showMessage("Please accept the terms first.");
                return;
            }

            const name = this.getElement("customerName")?.value.trim();
            const email = this.getElement("customerEmail")?.value.trim();

            if (!name || !email) {
                this.showMessage("Name aur email zaroori hain.");
                return;
            }

            if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
                this.showMessage("Valid email enter karein.");
                return;
            }

            this.isProcessing = true;
            this.setButtonLoading(true);

            try {
                if (!window.READORA_PAYMENT) {
                    throw new Error("Payment module load nahi hua.");
                }

                await window.READORA_PAYMENT.startPayment({
                    orderId: this.orderId
                });

            } catch (error) {
                console.error("Payment error:", error);
                this.showMessage(error.message || "Payment failed.");
            } finally {
                this.isProcessing = false;
                this.setButtonLoading(false);
            }
        },

        updateButtonState() {
            const button = this.getElement("payNowBtn");
            const terms = this.getElement("agreeTerms");

            if (button) {
                button.disabled = !terms?.checked || this.isProcessing;
            }
        },

        setButtonLoading(loading) {
            const button = this.getElement("payNowBtn");

            if (!button) return;

            button.disabled = loading ||
                !this.getElement("agreeTerms")?.checked;

            button.textContent = loading
                ? "Please wait..."
                : "Continue to UPI Payment";
        },

        formatPrice(amount) {
            return "₹" + Number(amount).toFixed(2);
        },

        showLoading() {
            if (this.getElement("checkoutLoading")) {
                this.getElement("checkoutLoading").style.display = "";
            }

            if (this.getElement("checkoutContent")) {
                this.getElement("checkoutContent").style.display = "none";
            }
        },

        showContent() {
            if (this.getElement("checkoutLoading")) {
                this.getElement("checkoutLoading").style.display = "none";
            }

            if (this.getElement("checkoutError")) {
                this.getElement("checkoutError").style.display = "none";
            }

            if (this.getElement("checkoutContent")) {
                this.getElement("checkoutContent").style.display = "";
            }

            this.updateButtonState();
        },

        showError(message) {
            if (this.getElement("checkoutLoading")) {
                this.getElement("checkoutLoading").style.display = "none";
            }

            if (this.getElement("checkoutContent")) {
                this.getElement("checkoutContent").style.display = "none";
            }

            if (this.getElement("checkoutError")) {
                this.getElement("checkoutError").style.display = "";
            }

            if (this.getElement("checkoutErrorText")) {
                this.getElement("checkoutErrorText").textContent = message;
            }
        },

        showMessage(message) {
            const element = this.getElement("paymentMessage");

            if (element) {
                element.textContent = message;
                element.style.display = "block";
            } else {
                alert(message);
            }
        }
    };

    window.READORA_CHECKOUT = Checkout;

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", () => {
            Checkout.init();
        });
    } else {
        Checkout.init();
    }

})();
