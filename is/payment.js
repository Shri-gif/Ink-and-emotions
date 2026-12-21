
/* =====================================================
   READORA - PAYMENT MANAGEMENT
   File: js/payment.js
   ===================================================== */

(function () {
    "use strict";

    const Payment = {

        isProcessing: false,

        CONFIG: {
            createPaymentFunction: "create-payment",
            verifyPaymentFunction: "verify-payment",
            successPage: "payment-success.html",
            failedPage: "payment-failed.html",
            razorpayScript:
                "https://checkout.razorpay.com/v1/checkout.js"
        },

        async loadRazorpay() {
            if (window.Razorpay) return true;

            return new Promise((resolve, reject) => {
                const existing = document.querySelector(
                    'script[src="' + this.CONFIG.razorpayScript + '"]'
                );

                if (existing) {
                    existing.addEventListener("load", () => resolve(true));
                    existing.addEventListener("error", reject);
                    return;
                }

                const script = document.createElement("script");
                script.src = this.CONFIG.razorpayScript;
                script.async = true;

                script.onload = () => resolve(true);
                script.onerror = () => reject(
                    new Error("Payment gateway load nahi ho paaya.")
                );

                document.head.appendChild(script);
            });
        },

        async getClient() {
            const client = window.READORA?.getSupabase?.();

            if (!client) {
                throw new Error("Supabase connection available nahi hai.");
            }

            const {
                data: { session },
                error
            } = await client.auth.getSession();

            if (error || !session) {
                throw new Error("Payment ke liye login karna zaroori hai.");
            }

            return client;
        },

        async startPayment(data) {
            if (this.isProcessing) return;

            this.isProcessing = true;

            try {
                if (!data || !data.bookId || !data.customer) {
                    throw new Error("Invalid checkout information.");
                }

                const client = await this.getClient();

                await this.loadRazorpay();

                /*
                 * STEP 1:
                 * Backend creates the order.
                 *
                 * Backend must:
                 * - Verify authenticated user.
                 * - Fetch actual book price from database.
                 * - Check book is published.
                 * - Create order and payment record.
                 * - Create Razorpay order using secret key.
                 *
                 * Never trust price sent by frontend.
                 */

                const { data: orderData, error: orderError } =
                    await client.functions.invoke(
                        this.CONFIG.createPaymentFunction,
                        {
                            body: {
                                book_id: data.bookId,
                                customer: {
                                    name: data.customer.name,
                                    email: data.customer.email,
                                    phone: data.customer.phone
                                }
                            }
                        }
                    );

                if (orderError) {
                    throw new Error(
                        orderError.message || "Order create nahi ho paaya."
                    );
                }

                if (
                    !orderData ||
                    !orderData.razorpay_order_id ||
                    !orderData.razorpay_key_id ||
                    !orderData.amount ||
                    !orderData.currency
                ) {
                    throw new Error(
                        "Payment server se invalid response mila."
                    );
                }

                /*
                 * STEP 2:
                 * Open Razorpay Checkout.
                 */

                const options = {
                    key: orderData.razorpay_key_id,

                    amount: orderData.amount,
                    currency: orderData.currency,

                    name: "READORA",
                    description: orderData.book_title || "E-book Purchase",

                    order_id: orderData.razorpay_order_id,

                    prefill: {
                        name: data.customer.name,
                        email: data.customer.email,
                        contact: data.customer.phone
                    },

                    theme: {
                        color: "#B89552"
                    },

                    modal: {
                        ondismiss: () => {
                            this.isProcessing = false;
                        }
                    },

                    handler: async (response) => {
                        await this.verifyPayment(
                            response,
                            orderData
                        );
                    }
                };

                const razorpay = new window.Razorpay(options);

                razorpay.on("payment.failed", (response) => {
                    console.error(
                        "Razorpay payment failed:",
                        response.error
                    );

                    this.redirectFailed({
                        orderId: orderData.order_id,
                        reason: "Payment gateway reported failure."
                    });
                });

                razorpay.open();

            } catch (error) {
                console.error("Payment start error:", error);

                this.isProcessing = false;

                this.showMessage(
                    error.message || "Payment start nahi ho paaya."
                );
            }
        },

        /*
         * STEP 3:
         * Send Razorpay response to secure backend.
         *
         * Backend verifies:
         * - Razorpay signature.
         * - Razorpay order ID.
         * - Payment ID.
         * - Amount and currency.
         * - Existing order ownership.
         *
         * Backend grants book_access only after verification.
         */

        async verifyPayment(response, orderData) {
            try {
                const client = await this.getClient();

                const { data, error } =
                    await client.functions.invoke(
                        this.CONFIG.verifyPaymentFunction,
                        {
                            body: {
                                order_id: orderData.order_id,
                                razorpay_order_id:
                                    response.razorpay_order_id,
                                razorpay_payment_id:
                                    response.razorpay_payment_id,
                                razorpay_signature:
                                    response.razorpay_signature
                            }
                        }
                    );

                if (error) {
                    throw new Error(
                        error.message || "Payment verification pending."
                    );
                }

                if (!data || data.status !== "success") {
                    throw new Error(
                        "Payment abhi verify nahi hua hai."
                    );
                }

                /*
                 * Only backend-confirmed success reaches here.
                 */

                const params = new URLSearchParams({
                    order_id: orderData.order_id
                });

                window.location.href =
                    this.CONFIG.successPage + "?" + params.toString();

            } catch (error) {
                console.error("Payment verification error:", error);

                /*
                 * Do not mark payment as failed just because
                 * verification request encountered an error.
                 * The payment may already have succeeded.
                 */

                this.isProcessing = false;

                this.showMessage(
                    "Payment verification pending hai. Please My Library ya order status check karein. Dobara payment karne se pehle status confirm karein."
                );
            }
        },

        redirectFailed(data) {
            const params = new URLSearchParams();

            if (data.orderId) {
                params.set("order_id", data.orderId);
            }

            if (data.reason) {
                params.set("reason", data.reason);
            }

            window.location.href =
                this.CONFIG.failedPage + "?" + params.toString();
        },

        showMessage(message) {
            if (window.READORA_UTILS?.showToast) {
                window.READORA_UTILS.showToast(message, "error");
            } else {
                alert(message);
            }
        }
    };

    window.READORA_PAYMENT = Payment;

})();
