
/* =====================================================
   READORA - CHECKOUT MANAGEMENT
   File: js/checkout.js
   Payment: Personal UPI (Manual Verification)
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
                    error: authError
                } = await this.client.auth.getSession();

                if (authError || !session) {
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

                if (!bookId) {
                    throw new Error(
                        "Book ID nahi mila. Please book page se checkout karein."
                    );
                }

                await this.loadBook(bookId);
                this.fillCustomerDetails();

                this.showContent();

            } catch (error) {
                console.error("Checkout loading error:", error);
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
                throw new Error("Book nahi mili ya abhi available nahi hai.");
            }

            this.book = data;

            const price = Number(data.price);

            if (!Number.isFinite(price) || price < 0) {
                throw new Error("Book ki price valid nahi hai.");
            }

            this.displayBook();
        },

        displayBook() {
            const book = this.book;
            const price = Number(book.price || 0);

            const title = this.getElement("checkoutBookTitle");
            const author = this.getElement("checkoutBookAuthor");
            const cover = this.getElement("checkoutBookCover");
            const priceElement = this.getElement("checkoutBookPrice");
            const discount = this.getElement("checkoutDiscount");
            const tax = this.getElement("checkoutTax");
            const total = this.getElement("checkoutTotal");

            if (title) {
                title.textContent = book.title || "Untitled Book";
            }

            if (author) {
                author.textContent = book.author || "Unknown Author";
            }

            if (cover) {
                const imageUrl =
                    book.cover_image_url ||
                    book.cover_url ||
                    book.cover_image ||
                    "";

                if (imageUrl) {
                    cover.src = imageUrl;
                    cover.alt = book.title || "Book cover";
                }
            }

            if (priceElement) {
                priceElement.textContent = this.formatPrice(price);
            }

            if (discount) {
                discount.textContent = this.formatPrice(0);
            }

            if (tax) {
                tax.textContent = this.formatPrice(0);
            }

            if (total) {
                total.textContent = this.formatPrice(price);
            }
        },

        fillCustomerDetails() {
            const metadata = this.user.user_metadata || {};

            const name =
                metadata.full_name ||
                metadata.name ||
                "";

            const nameInput = this.getElement("customerName");
            const emailInput = this.getElement("customerEmail");

            if (nameInput) {
                nameInput.value = name;
            }

            if (emailInput) {
                emailInput.value = this.user.email || "";
            }
        },

        async createOrder() {
            const price = Number(this.book.price);

            const orderNumber =
                "RD-" +
                Date.now().toString() +
                "-" +
                Math.floor(Math.random() * 10000);

            const { data: order, error: orderError } =
                await this.client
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

            if (orderError || !order) {
                console.error("Order creation error:", orderError);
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
                console.error("Order item error:", itemError);
                throw new Error(
                    "Order item save nahi ho paaya. Admin se contact karein."
                );
            }

            this.orderId = order.id;

            return order.id;
        },

        async handlePayment() {
            if (this.isProcessing) return;

            const terms = this.getElement("agreeTerms");

            if (!terms || !terms.checked) {
                this.showMessage(
                    "Payment se pehle terms and conditions accept karein."
                );
                return;
            }

            const name = this.getElement("customerName")?.value.trim();
            const email = this.getElement("customerEmail")?.value.trim();
            const phone = this.getElement("customerPhone")?.value.trim();

            if (!name || !email) {
                this.showMessage("Name aur email zaroori hain.");
                return;
            }

            if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
                this.showMessage("Valid email address enter karein.");
                return;
            }

            this.isProcessing = true;
            this.setButtonLoading(true);

            try {
                const orderId = await this.createOrder();

                if (!window.READORA_PAYMENT) {
                    throw new Error("Payment module load nahi hua.");
                }

                this.showMessage(
                    "UPI payment prepare ho raha hai..."
                );

                await window.READORA_PAYMENT.startPayment({
                    orderId: orderId,
                    customerName: name,
                    customerEmail: email,
                    customerPhone: phone
                });

            } catch (error) {
                console.error("Checkout payment error:", error);
                this.showMessage(
                    error.message || "Payment start nahi ho paaya."
                );
            } finally {
                this.isProcessing = false;
                this.setButtonLoading(false);
            }
        },

        updateButtonState() {
            const button = this.getElement("payNowBtn");
            const terms = this.getElement("agreeTerms");

            if (button && terms) {
                button.disabled = !terms.checked;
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
