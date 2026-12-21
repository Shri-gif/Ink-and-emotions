
/* =====================================================
   READORA - CUSTOMER MANAGEMENT
   File: js/customer.js
   ===================================================== */

(function () {
    "use strict";

    const Customer = {

        client: null,
        currentUser: null,

        async init() {
            this.client = window.READORA?.getSupabase?.();

            if (!this.client) {
                console.warn("READORA: Supabase not initialized.");
                return;
            }

            await this.loadCurrentUser();
            this.bindEvents();
        },

        async loadCurrentUser() {
            try {
                const {
                    data: { user },
                    error
                } = await this.client.auth.getUser();

                if (error) throw error;

                this.currentUser = user || null;

                return this.currentUser;

            } catch (error) {
                console.error("Customer authentication error:", error);
                return null;
            }
        },

        async getProfile() {
            try {
                if (!this.currentUser) {
                    await this.loadCurrentUser();
                }

                if (!this.currentUser) {
                    throw new Error("Please login first.");
                }

                const { data, error } = await this.client
                    .from("profiles")
                    .select("id, full_name, email, phone, updated_at")
                    .eq("id", this.currentUser.id)
                    .maybeSingle();

                if (error) throw error;

                return data;

            } catch (error) {
                console.error("Profile fetch error:", error);
                throw error;
            }
        },

        async updateProfile(profileData) {
            try {
                if (!this.currentUser) {
                    await this.loadCurrentUser();
                }

                if (!this.currentUser) {
                    throw new Error("Please login first.");
                }

                const fullName = String(
                    profileData.full_name || ""
                ).trim();

                const phone = String(
                    profileData.phone || ""
                ).trim();

                if (!fullName) {
                    throw new Error("Name is required.");
                }

                const { data, error } = await this.client
                    .from("profiles")
                    .upsert({
                        id: this.currentUser.id,
                        full_name: fullName,
                        email: this.currentUser.email,
                        phone: phone,
                        updated_at: new Date().toISOString()
                    })
                    .select()
                    .single();

                if (error) throw error;

                this.showMessage(
                    "Profile successfully update ho gaya.",
                    "success"
                );

                return data;

            } catch (error) {
                console.error("Profile update error:", error);
                this.showMessage(error.message, "error");
                throw error;
            }
        },

        async getOrders() {
            try {
                if (!this.currentUser) {
                    await this.loadCurrentUser();
                }

                if (!this.currentUser) {
                    throw new Error("Please login first.");
                }

                const { data, error } = await this.client
                    .from("orders")
                    .select(`
                        id,
                        order_number,
                        total_amount,
                        currency,
                        status,
                        created_at,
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
                    .eq("user_id", this.currentUser.id)
                    .order("created_at", {
                        ascending: false
                    });

                if (error) throw error;

                return data || [];

            } catch (error) {
                console.error("Customer orders error:", error);
                throw error;
            }
        },

        async renderOrders(containerSelector) {
            const container = document.querySelector(containerSelector);

            if (!container) return;

            container.innerHTML = "<p>Loading orders...</p>";

            try {
                const orders = await this.getOrders();

                if (!orders.length) {
                    container.innerHTML =
                        '<p class="empty-state">Abhi tak koi order nahi hai.</p>';
                    return;
                }

                container.innerHTML = orders.map(order => {

                    const items = (order.order_items || [])
                        .map(item => {
                            const bookTitle = item.books?.title ||
                                "E-book";

                            return `
                                <div class="customer-order-book">
                                    <span>${this.escapeHTML(bookTitle)}</span>
                                    <span>Qty: ${Number(item.quantity || 1)}</span>
                                </div>
                            `;
                        })
                        .join("");

                    return `
                        <article class="customer-order-card">
                            <div class="customer-order-header">
                                <strong>
                                    Order #${this.escapeHTML(
                                        order.order_number || order.id
                                    )}
                                </strong>

                                <span class="status-badge">
                                    ${this.escapeHTML(order.status || "pending")}
                                </span>
                            </div>

                            <div class="customer-order-items">
                                ${items}
                            </div>

                            <div class="customer-order-footer">
                                <span>
                                    ${this.formatDate(order.created_at)}
                                </span>

                                <strong>
                                    ${this.formatCurrency(
                                        order.total_amount,
                                        order.currency
                                    )}
                                </strong>
                            </div>
                        </article>
                    `;

                }).join("");

            } catch (error) {
                console.error("Order rendering error:", error);

                container.innerHTML =
                    '<p class="error-message">Orders load nahi ho paaye.</p>';
            }
        },

        async submitContactForm(form) {
            try {
                if (!form) {
                    throw new Error("Contact form nahi mila.");
                }

                const formData = new FormData(form);

                const name = String(
                    formData.get("name") || ""
                ).trim();

                const email = String(
                    formData.get("email") || ""
                ).trim();

                const subject = String(
                    formData.get("subject") || ""
                ).trim();

                const message = String(
                    formData.get("message") || ""
                ).trim();

                if (!name || !email || !message) {
                    throw new Error(
                        "Please required fields fill karein."
                    );
                }

                if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
                    throw new Error("Valid email enter karein.");
                }

                const { error } = await this.client
                    .from("contact_messages")
                    .insert({
                        user_id: this.currentUser?.id || null,
                        name: name,
                        email: email,
                        subject: subject,
                        message: message
                    });

                if (error) throw error;

                form.reset();

                this.showMessage(
                    "Your message successfully submit ho gaya.",
                    "success"
                );

                return true;

            } catch (error) {
                console.error("Contact submission error:", error);

                this.showMessage(
                    error.message || "Message submit nahi ho paaya.",
                    "error"
                );

                return false;
            }
        },

        bindEvents() {
            const profileForm = document.querySelector(
                "#customerProfileForm"
            );

            if (profileForm) {
                profileForm.addEventListener("submit", async (event) => {
                    event.preventDefault();

                    const formData = new FormData(profileForm);

                    await this.updateProfile({
                        full_name: formData.get("full_name"),
                        phone: formData.get("phone")
                    });
                });
            }

            const contactForm = document.querySelector(
                "#contactForm"
            );

            if (contactForm) {
                contactForm.addEventListener("submit", async (event) => {
                    event.preventDefault();

                    await this.submitContactForm(contactForm);
                });
            }
        },

        formatCurrency(amount, currency = "INR") {
            const value = Number(amount || 0);

            return new Intl.NumberFormat("en-IN", {
                style: "currency",
                currency: currency || "INR"
            }).format(value);
        },

        formatDate(date) {
            if (!date) return "-";

            return new Date(date).toLocaleDateString("en-IN", {
                day: "2-digit",
                month: "short",
                year: "numeric"
            });
        },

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

        showMessage(message, type = "info") {
            if (window.READORA_UTILS?.showToast) {
                window.READORA_UTILS.showToast(message, type);
            } else {
                alert(message);
            }
        }
    };

    window.READORA_CUSTOMER = Customer;

    document.addEventListener("DOMContentLoaded", function () {
        Customer.init();
    });

})();
