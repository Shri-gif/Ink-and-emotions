
/* =====================================================
   READORA - PAYMENT MANAGEMENT
   File: js/payment.js
   Payment: Personal UPI (Manual Verification)
   ===================================================== */

(function () {
    "use strict";

    const Payment = {

        isProcessing: false,

        CONFIG: {
            createPaymentFunction: "create-payment",
            successPage: "payment-success.html",
            failedPage: "payment-failed.html"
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
                throw new Error("Payment ke liye login zaroori hai.");
            }

            return client;
        },

        async startPayment(data) {

            if (this.isProcessing) return;

            this.isProcessing = true;

            try {

                if (!data || !data.orderId) {
                    throw new Error("Invalid order information.");
                }

                const client = await this.getClient();

                // STEP 1: Create UPI payment intent.
                const {
                    data: paymentData,
                    error
                } = await client.functions.invoke(
                    this.CONFIG.createPaymentFunction,
                    {
                        body: {
                            order_id: data.orderId
                        }
                    }
                );

                if (error) {
                    throw new Error(
                        error.message || "Payment create nahi ho paaya."
                    );
                }

                if (
                    !paymentData ||
                    !paymentData.success ||
                    !paymentData.payment_id ||
                    !paymentData.upi_url ||
                    !paymentData.amount
                ) {
                    throw new Error("Invalid payment response.");
                }

                // STEP 2: Validate UPI intent URL.
                const upiUrl = new URL(paymentData.upi_url);

                if (
                    upiUrl.protocol !== "upi:" ||
                    upiUrl.hostname !== "pay"
                ) {
                    throw new Error("Invalid UPI payment link.");
                }

                // STEP 3: Show payment information.
                const amount = Number(paymentData.amount);

                if (!Number.isFinite(amount) || amount <= 0) {
                    throw new Error("Invalid payment amount.");
                }

                const confirmed = window.confirm(
                    "READORA Payment\n\n" +
                    "Amount: ₹" + amount.toFixed(2) +
                    "\n\nUPI app open karke payment complete karein."
                );

                if (!confirmed) {
                    this.isProcessing = false;
                    return;
                }

                /*
                 * UPI app opens here.
                 *
                 * Returning from UPI app does NOT mean
                 * payment has been verified.
                 *
                 * Admin must check actual bank transaction.
                 */

                window.location.href = paymentData.upi_url;

            } catch (error) {

                console.error("Payment start error:", error);

                this.isProcessing = false;

                this.showMessage(
                    error.message || "Payment start nahi ho paaya."
                );
            }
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
