
/* =====================================================
   READORA - CHECKOUT
   File: js/checkout.js
   ===================================================== */

(function () {
    "use strict";

    const Checkout = {
        book: null,
        bookId: null,
        isProcessing: false,

        init: async function () {
            this.bookId = new URLSearchParams(
                window.location.search
            ).get("book");

            if (!this.bookId) {
                this.showError("Book ID nahi mila. Please book dobara select karein.");
                return;
            }

            await this.loadBook();
            this.bindEvents();
            await this.loadCustomerDetails();
        },

        getElement: function (selectors) {
            for (const selector of selectors) {
                const element = document.querySelector(selector);
                if (element) return element;
            }
            return null;
        },

        loadBook: async function () {
            try {
                if (
                    !window.READORA_BOOKS ||
                    typeof window.READORA_BOOKS.getBookById !== "function"
                ) {
                    throw new Error("Books module load nahi hua.");
                }

                const book = await window.READORA_BOOKS.getBookById(
                    this.bookId
                );

                if (!book) {
                    throw new Error("Book nahi mili.");
                }

                if (book.status !== "published") {
                    throw new Error("Ye book abhi purchase ke liye available nahi hai.");
                }

                this.book = book;
                this.renderBook();

            } catch (error) {
                console.error("Checkout book error:", error);
                this.showError(error.message || "Book details load nahi ho paayi.");
            }
        },

        renderBook: function () {
            if (!this.book) return;

            const book = this.book;

            const title = this.getElement([
                "#checkoutBookTitle",
                "#bookTitle",
                "[data-checkout-title]"
            ]);

            const author = this.getElement([
                "#checkoutBookAuthor",
                "#bookAuthor",
                "[data-checkout-author]"
            ]);

            const cover = this.getElement([
                "#checkoutBookCover",
                "#bookCover",
                "[data-checkout-cover]"
            ]);

            const price = this.getElement([
                "#checkoutBookPrice",
                "#bookPrice",
                "[data-checkout-price]"
            ]);

            const mrp = this.getElement([
                "#checkoutBookMrp",
                "#bookMrp",
                "[data-checkout-mrp]"
            ]);

            const total = this.getElement([
                "#checkoutTotal",
                "#orderTotal",
                "[data-checkout-total]"
            ]);

            const quantity = this.getElement([
                "#checkoutQuantity",
                "[data-checkout-quantity]"
            ]);

            const bookName = book.title || "Untitled Book";
            const bookPrice = Number(book.price || 0);
            const bookMrp = Number(book.mrp || book.price || 0);

            if (title) title.textContent = bookName;

            if (author) {
                author.textContent = book.author
                    ? "By " + book.author
                    : "";
            }

            if (cover) {
                cover.src = book.cover_url || "assets/images/book-placeholder.png";
                cover.alt = bookName;

                cover.onerror = function () {
                    this.onerror = null;
                    this.src = "assets/images/book-placeholder.png";
                };
            }

            if (price) {
                price.textContent = this.formatCurrency(bookPrice);
            }

            if (mrp) {
                mrp.textContent = this.formatCurrency(bookMrp);

                if (bookMrp <= bookPrice) {
                    mrp.hidden = true;
                }
            }

            if (total) {
                total.textContent = this.formatCurrency(bookPrice);
            }

            if (quantity) {
                quantity.textContent = "1";
            }

            const hiddenBookId = this.getElement([
                "#checkoutBookId",
                'input[name="book_id"]'
            ]);

            if (hiddenBookId) {
                hiddenBookId.value = book.id;
            }
        },

        loadCustomerDetails: async function () {
            try {
                const client = window.READORA?.getSupabase?.();

                if (!client) return;

                const {
                    data: { user },
                    error
                } = await client.auth.getUser();

                if (error || !user) return;

                const email = this.getElement([
                    "#customerEmail",
                    "#checkoutEmail",
                    'input[name="email"]'
                ]);

                if (email && !email.value) {
                    email.value = user.email || "";
                }

                const { data: profile } = await client
                    .from("profiles")
                    .select("full_name, phone")
                    .eq("id", user.id)
                    .maybeSingle();

                if (profile) {
                    const name = this.getElement([
                        "#customerName",
                        "#checkoutName",
                        'input[name="name"]'
                    ]);

                    const phone = this.getElement([
                        "#customerPhone",
                        "#checkoutPhone",
                        'input[name="phone"]'
                    ]);

                    if (name && !name.value) {
                        name.value = profile.full_name || "";
                    }

                    if (phone && !phone.value) {
                        phone.value = profile.phone || "";
                    }
                }

            } catch (error) {
                console.error("Customer details error:", error);
            }
        },

        bindEvents: function () {
            const form = this.getElement([
                "#checkoutForm",
                "#paymentForm",
                "[data-checkout-form]"
            ]);

            if (form) {
                form.addEventListener("submit", (event) => {
                    event.preventDefault();
                    this.handleSubmit(form);
                });
            }

            const payButton = this.getElement([
                "#payNowBtn",
                "#placeOrderBtn",
                "[data-pay-now]"
            ]);

            if (payButton && !form) {
                payButton.addEventListener("click", () => {
                    this.handleSubmit(null);
                });
            }
        },

        getCustomerData: function () {
            const name = this.getElement([
                "#customerName",
                "#checkoutName",
                'input[name="name"]'
            ]);

            const email = this.getElement([
                "#customerEmail",
                "#checkoutEmail",
                'input[name="email"]'
            ]);

            const phone = this.getElement([
                "#customerPhone",
                "#checkoutPhone",
                'input[name="phone"]'
            ]);

            return {
                name: name?.value.trim() || "",
                email: email?.value.trim() || "",
                phone: phone?.value.trim() || ""
            };
        },

        validate: function () {
            const customer = this.getCustomerData();

            if (!customer.name) {
                this.showError("Please apna naam enter karein.");
                return false;
            }

            if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customer.email)) {
                this.showError("Valid email address enter karein.");
                return false;
            }

            if (!/^[0-9]{10,15}$/.test(
                customer.phone.replace(/[\s+()-]/g, "")
            )) {
                this.showError("Valid phone number enter karein.");
                return false;
            }

            const terms = this.getElement([
                "#agreeTerms",
                "#acceptTerms",
                'input[name="terms"]'
            ]);

            if (terms && !terms.checked) {
                this.showError("Please terms and conditions accept karein.");
                return false;
            }

            if (!this.book || !this.bookId) {
                this.showError("Book details available nahi hain.");
                return false;
            }

            return true;
        },

        handleSubmit: async function () {
            if (this.isProcessing) return;

            if (!this.validate()) return;

            this.isProcessing = true;
            this.setButtonLoading(true);

            try {
                if (
                    !window.READORA_PAYMENT ||
                    typeof window.READORA_PAYMENT.startPayment !== "function"
                ) {
                    throw new Error("Payment module abhi load nahi hua.");
                }

                const customer = this.getCustomerData();

                await window.READORA_PAYMENT.startPayment({
                    bookId: this.bookId,
                    customer: customer
                });

            } catch (error) {
                console.error("Checkout error:", error);
                this.showError(
                    error.message || "Checkout process complete nahi ho paaya."
                );

                this.isProcessing = false;
                this.setButtonLoading(false);
            }
        },

        setButtonLoading: function (loading) {
            const button = this.getElement([
                "#payNowBtn",
                "#placeOrderBtn",
                "[data-pay-now]"
            ]);

            if (!button) return;

            if (loading) {
                button.dataset.originalText = button.textContent;
                button.disabled = true;
                button.textContent = "Processing...";
            } else {
                button.disabled = false;
                button.textContent =
                    button.dataset.originalText || "Pay Now";
            }
        },

        formatCurrency: function (amount) {
            if (window.READORA_UTILS?.formatCurrency) {
                return window.READORA_UTILS.formatCurrency(amount);
            }

            return new Intl.NumberFormat("en-IN", {
                style: "currency",
                currency: "INR"
            }).format(amount);
        },

        showError: function (message) {
            if (window.READORA_UTILS?.showToast) {
                window.READORA_UTILS.showToast(message, "error");
                return;
            }

            const errorBox = this.getElement([
                "#checkoutError",
                "#formError",
                "[data-checkout-error]"
            ]);

            if (errorBox) {
                errorBox.textContent = message;
                errorBox.hidden = false;
            } else {
                alert(message);
            }
        }
    };

    window.READORA_CHECKOUT = Checkout;

    document.addEventListener("DOMContentLoaded", function () {
        Checkout.init();
    });

})();
