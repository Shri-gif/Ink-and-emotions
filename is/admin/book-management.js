
/* =====================================================
   READORA - ADMIN BOOK MANAGEMENT
   File: js/admin/book-management.js
   ===================================================== */

(function () {
    "use strict";

    const BookManagement = {

        client: null,
        books: [],
        searchTerm: "",
        statusFilter: "all",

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
            await this.loadBooks();
        },

        loadBooks: async function () {
            this.setLoading(true);

            try {
                const { data, error } = await this.client
                    .from("books")
                    .select(`
                        id,
                        title,
                        author,
                        price,
                        mrp,
                        category_id,
                        status,
                        cover_url,
                        created_at,
                        is_featured
                    `)
                    .order("created_at", {
                        ascending: false
                    });

                if (error) throw error;

                this.books = data || [];

                this.renderBooks();
                this.renderStats();

            } catch (error) {
                console.error("Books loading error:", error);
                this.showMessage(
                    error.message || "Books load nahi ho paayi.",
                    "error"
                );
            } finally {
                this.setLoading(false);
            }
        },

        renderBooks: function () {
            const container = document.querySelector(
                "#booksTableBody"
            );

            if (!container) return;

            const filteredBooks = this.books.filter(book => {

                const search = this.searchTerm.toLowerCase();

                const matchesSearch =
                    !search ||
                    (book.title || "").toLowerCase().includes(search) ||
                    (book.author || "").toLowerCase().includes(search);

                const matchesStatus =
                    this.statusFilter === "all" ||
                    book.status === this.statusFilter;

                return matchesSearch && matchesStatus;
            });

            if (!filteredBooks.length) {
                container.innerHTML = `
                    <tr>
                        <td colspan="7">
                            No books found.
                        </td>
                    </tr>
                `;

                return;
            }

            container.innerHTML = filteredBooks.map(book => `
                <tr>
                    <td>
                        <div class="admin-book-info">
                            ${
                                book.cover_url
                                    ? `<img
                                        src="${this.escape(book.cover_url)}"
                                        alt="${this.escape(book.title)}"
                                        class="admin-book-cover"
                                      >`
                                    : ""
                            }

                            <strong>
                                ${this.escape(book.title)}
                            </strong>
                        </div>
                    </td>

                    <td>${this.escape(book.author || "-")}</td>

                    <td>
                        ${this.currency(book.price)}
                    </td>

                    <td>
                        <span class="status-badge status-${this.escape(book.status)}">
                            ${this.escape(book.status)}
                        </span>
                    </td>

                    <td>
                        ${book.is_featured ? "Yes" : "No"}
                    </td>

                    <td>
                        ${this.date(book.created_at)}
                    </td>

                    <td>
                        <div class="admin-table-actions">

                            <button
                                type="button"
                                class="btn btn-sm btn-secondary"
                                data-action="edit"
                                data-id="${this.escape(book.id)}"
                            >
                                Edit
                            </button>

                            <button
                                type="button"
                                class="btn btn-sm btn-danger"
                                data-action="delete"
                                data-id="${this.escape(book.id)}"
                            >
                                Delete
                            </button>

                        </div>
                    </td>
                </tr>
            `).join("");
        },

        renderStats: function () {
            const total = this.books.length;

            const published = this.books.filter(
                book => book.status === "published"
            ).length;

            const drafts = this.books.filter(
                book => book.status === "draft"
            ).length;

            this.setText("#totalBooksCount", total);
            this.setText("#publishedBooksCount", published);
            this.setText("#draftBooksCount", drafts);
        },

        bindEvents: function () {
            const searchInput = document.querySelector(
                "#bookSearch"
            );

            if (searchInput) {
                searchInput.addEventListener("input", event => {
                    this.searchTerm = event.target.value.trim();
                    this.renderBooks();
                });
            }

            const statusFilter = document.querySelector(
                "#bookStatusFilter"
            );

            if (statusFilter) {
                statusFilter.addEventListener("change", event => {
                    this.statusFilter = event.target.value;
                    this.renderBooks();
                });
            }

            const table = document.querySelector(
                "#booksTableBody"
            );

            if (table) {
                table.addEventListener("click", event => {
                    const button = event.target.closest(
                        "button[data-action]"
                    );

                    if (!button) return;

                    const id = button.dataset.id;
                    const action = button.dataset.action;

                    if (action === "edit") {
                        this.editBook(id);
                    }

                    if (action === "delete") {
                        this.deleteBook(id);
                    }
                });
            }

            const addButton = document.querySelector(
                "#addBookBtn"
            );

            if (addButton) {
                addButton.addEventListener("click", () => {
                    window.location.href = "add-book.html";
                });
            }

            const refreshButton = document.querySelector(
                "#refreshBooks"
            );

            if (refreshButton) {
                refreshButton.addEventListener("click", () => {
                    this.loadBooks();
                });
            }
        },

        editBook: function (id) {
            if (!id) return;

            window.location.href =
                "edit-book.html?id=" + encodeURIComponent(id);
        },

        async deleteBook(id) {
            if (!id) return;

            const book = this.books.find(
                item => item.id === id
            );

            if (!book) return;

            const confirmed = window.confirm(
                `Kya aap "${book.title}" ko delete karna chahte hain?`
            );

            if (!confirmed) return;

            try {
                /*
                 * Restrict deletion if purchases/access records exist.
                 * Preserve purchased customer access.
                 *
                 * Books with existing purchases should generally
                 * be unpublished instead of permanently deleted.
                 */

                const { count, error: accessError } = await this.client
                    .from("book_access")
                    .select("id", {
                        count: "exact",
                        head: true
                    })
                    .eq("book_id", id);

                if (accessError) throw accessError;

                if (count > 0) {
                    throw new Error(
                        "Is book ke customers ke paas access hai. Permanent delete karne ke bajay ise Draft karein."
                    );
                }

                const { error } = await this.client
                    .from("books")
                    .delete()
                    .eq("id", id);

                if (error) throw error;

                this.showMessage(
                    "Book successfully delete ho gayi.",
                    "success"
                );

                await this.loadBooks();

            } catch (error) {
                console.error("Book deletion error:", error);

                this.showMessage(
                    error.message || "Book delete nahi ho paayi.",
                    "error"
                );
            }
        },

        async updateStatus(id, status) {
            if (!id) return;

            const allowedStatuses = ["published", "draft"];

            if (!allowedStatuses.includes(status)) {
                throw new Error("Invalid book status.");
            }

            try {
                const { error } = await this.client
                    .from("books")
                    .update({
                        status: status,
                        updated_at: new Date().toISOString()
                    })
                    .eq("id", id);

                if (error) throw error;

                await this.loadBooks();

                this.showMessage(
                    "Book status update ho gaya.",
                    "success"
                );

            } catch (error) {
                console.error("Book status error:", error);
                this.showMessage(error.message, "error");
            }
        },

        setText: function (selector, value) {
            const element = document.querySelector(selector);

            if (element) {
                element.textContent = value;
            }
        },

        setLoading: function (loading) {
            const loader = document.querySelector(
                "#booksLoader"
            );

            if (loader) {
                loader.hidden = !loading;
            }
        },

        currency: function (amount) {
            return new Intl.NumberFormat("en-IN", {
                style: "currency",
                currency: "INR"
            }).format(Number(amount || 0));
        },

        date: function (value) {
            if (!value) return "-";

            return new Date(value).toLocaleDateString("en-IN", {
                day: "2-digit",
                month: "short",
                year: "numeric"
            });
        },

        escape: function (value) {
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

        showMessage: function (message, type = "info") {
            if (window.READORA_UTILS?.showToast) {
                window.READORA_UTILS.showToast(message, type);
            } else {
                alert(message);
            }
        }
    };

    window.READORA_BOOK_MANAGEMENT = BookManagement;

    document.addEventListener("DOMContentLoaded", function () {
        BookManagement.init();
    });

})();
