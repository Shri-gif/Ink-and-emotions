
/* =====================================================
   READORA - BOOKS MANAGEMENT
   File: js/books.js
===================================================== */

(function () {
    "use strict";

    const supabase = window.READORA?.getSupabase?.();
    const CONFIG = window.READORA_CONFIG || {};
    const UTILS = window.READORA_UTILS || {};

    if (!supabase) {
        console.error("READORA: Supabase client not available.");
        return;
    }

    let allBooks = [];
    let allCategories = [];

    /* =================================================
       HELPERS
    ================================================= */

    function escapeHTML(value) {
        return UTILS.escapeHTML
            ? UTILS.escapeHTML(value)
            : String(value ?? "").replace(/[&<>"']/g, char => ({
                "&": "&amp;",
                "<": "&lt;",
                ">": "&gt;",
                '"': "&quot;",
                "'": "&#039;"
            })[char]);
    }

    function formatPrice(price) {

        return UTILS.formatCurrency
            ? UTILS.formatCurrency(price)
            : `₹${Number(price || 0).toFixed(2)}`;

    }

    function showToast(message, type = "info") {

        if (UTILS.showToast) {
            UTILS.showToast(message, type);
        } else {
            console.log(message);
        }

    }

    function getBookUrl(bookId) {

        return `book-details.html?id=${encodeURIComponent(bookId)}`;

    }

    function getCoverUrl(book) {

        if (book.cover_url) {
            return book.cover_url;
        }

        return CONFIG.defaultBookCover ||
            "assets/images/default-book.png";

    }

    function getBookCategory(book) {

        if (book.categories?.name) {
            return book.categories.name;
        }

        if (book.category_name) {
            return book.category_name;
        }

        return "General";

    }

    /* =================================================
       BOOK CARD HTML
    ================================================= */

    function createBookCard(book) {

        const id = escapeHTML(book.id);
        const title = escapeHTML(book.title || "Untitled Book");
        const author = escapeHTML(book.author || "Unknown Author");
        const category = escapeHTML(getBookCategory(book));
        const description = escapeHTML(
            book.short_description ||
            book.description ||
            "Discover this book on READORA."
        );

        const cover = escapeHTML(getCoverUrl(book));

        const price = Number(book.price || 0);
        const mrp = Number(book.mrp || 0);

        const isFree = price <= 0;

        const discount = (
            mrp > price && mrp > 0
        )
            ? Math.round(((mrp - price) / mrp) * 100)
            : 0;

        return `
            <article class="book-card" data-book-id="${id}">

                <a
                    href="${getBookUrl(book.id)}"
                    class="book-cover-link"
                    aria-label="View ${title}"
                >

                    <div class="book-cover">

                        <img
                            src="${cover}"
                            alt="${title} cover"
                            loading="lazy"
                            onerror="this.onerror=null;this.src='assets/images/default-book.png';"
                        >

                        ${discount > 0
                            ? `<span class="book-discount">${discount}% OFF</span>`
                            : ""
                        }

                    </div>

                </a>

                <div class="book-info">

                    <span class="book-category">
                        ${category}
                    </span>

                    <h3 class="book-title">
                        <a href="${getBookUrl(book.id)}">
                            ${title}
                        </a>
                    </h3>

                    <p class="book-author">
                        By ${author}
                    </p>

                    <p class="book-description">
                        ${description}
                    </p>

                    <div class="book-card-bottom">

                        <div class="book-price">

                            <strong>
                                ${isFree ? "Free" : formatPrice(price)}
                            </strong>

                            ${discount > 0
                                ? `<del>${formatPrice(mrp)}</del>`
                                : ""
                            }

                        </div>

                        <a
                            href="${getBookUrl(book.id)}"
                            class="btn btn-primary btn-small"
                        >
                            View Book
                        </a>

                    </div>

                </div>

            </article>
        `;

    }

    /* =================================================
       FETCH PUBLISHED BOOKS
    ================================================= */

    async function fetchBooks(options = {}) {

        const {
            categoryId = null,
            search = "",
            sort = "latest",
            limit = null,
            featured = false
        } = options;

        try {

            let query = supabase
                .from("books")
                .select(`
                    id,
                    title,
                    author,
                    description,
                    short_description,
                    price,
                    mrp,
                    cover_url,
                    preview_url,
                    category_id,
                    language,
                    page_count,
                    is_featured,
                    status,
                    created_at,
                    categories (
                        id,
                        name
                    )
                `)
                .eq("status", "published");

            if (categoryId) {
                query = query.eq("category_id", categoryId);
            }

            if (featured) {
                query = query.eq("is_featured", true);
            }

            if (search.trim()) {

                const safeSearch = search
                    .trim()
                    .replace(/[,%()]/g, " ");

                query = query.or(
                    `title.ilike.%${safeSearch}%,author.ilike.%${safeSearch}%,description.ilike.%${safeSearch}%`
                );

            }

            switch (sort) {

                case "price-low":
                    query = query.order("price", {
                        ascending: true
                    });
                    break;

                case "price-high":
                    query = query.order("price", {
                        ascending: false
                    });
                    break;

                case "title":
                    query = query.order("title", {
                        ascending: true
                    });
                    break;

                case "oldest":
                    query = query.order("created_at", {
                        ascending: true
                    });
                    break;

                default:
                    query = query.order("created_at", {
                        ascending: false
                    });

            }

            if (limit && Number.isInteger(limit) && limit > 0) {
                query = query.limit(limit);
            }

            const { data, error } = await query;

            if (error) throw error;

            return data || [];

        } catch (error) {

            console.error("Fetch books error:", error);

            throw error;

        }

    }

    /* =================================================
       FETCH CATEGORIES
    ================================================= */

    async function fetchCategories() {

        try {

            const { data, error } = await supabase
                .from("categories")
                .select("id, name")
                .order("name", {
                    ascending: true
                });

            if (error) throw error;

            allCategories = data || [];

            return allCategories;

        } catch (error) {

            console.error("Fetch categories error:", error);

            return [];

        }

    }

    /* =================================================
       DISPLAY BOOKS
    ================================================= */

    function displayBooks(container, books) {

        if (!container) return;

        if (!books || books.length === 0) {

            container.innerHTML = "";

            return;

        }

        container.innerHTML = books
            .map(createBookCard)
            .join("");

    }

    /* =================================================
       HOMEPAGE FEATURED BOOKS
    ================================================= */

    async function loadFeaturedBooks() {

        const container = document.getElementById("featuredBooks");

        if (!container) return;

        try {

            container.innerHTML =
                '<p class="loading-message">Loading featured books...</p>';

            const books = await fetchBooks({
                featured: true,
                limit: 4,
                sort: "latest"
            });

            displayBooks(container, books);

            if (books.length === 0) {
                container.innerHTML =
                    '<p class="empty-message">Featured books will appear here soon.</p>';
            }

        } catch (error) {

            container.innerHTML =
                '<p class="error-message">Unable to load featured books.</p>';

        }

    }

    /* =================================================
       HOMEPAGE LATEST BOOKS
    ================================================= */

    async function loadLatestBooks() {

        const container = document.getElementById("latestBooks");

        if (!container) return;

        try {

            container.innerHTML =
                '<p class="loading-message">Loading latest books...</p>';

            const books = await fetchBooks({
                limit: 8,
                sort: "latest"
            });

            displayBooks(container, books);

            if (books.length === 0) {
                container.innerHTML =
                    '<p class="empty-message">No books available yet.</p>';
            }

        } catch (error) {

            container.innerHTML =
                '<p class="error-message">Unable to load latest books.</p>';

        }

    }

    /* =================================================
       CATEGORY FILTER OPTIONS
    ================================================= */

    async function populateCategoryFilter() {

        const select = document.getElementById("categoryFilter");

        if (!select) return;

        const categories = await fetchCategories();

        select.innerHTML = `
            <option value="">All Categories</option>
            ${categories.map(category => `
                <option value="${escapeHTML(category.id)}">
                    ${escapeHTML(category.name)}
                </option>
            `).join("")}
        `;

    }

    /* =================================================
       BOOKS PAGE
    ================================================= */

    async function loadAllBooks() {

        const container = document.getElementById("allBooks");
        const count = document.getElementById("bookCount");
        const empty = document.getElementById("emptyBooks");
        const errorBox = document.getElementById("booksError");
        const loading = document.getElementById("booksLoading");

        if (!container) return;

        if (empty) empty.hidden = true;
        if (errorBox) errorBox.hidden = true;

        if (loading) loading.hidden = false;

        container.innerHTML = "";

        try {

            await populateCategoryFilter();

            allBooks = await fetchBooks({
                sort: "latest"
            });

            renderFilteredBooks();

        } catch (error) {

            console.error("Load all books error:", error);

            if (errorBox) {
                errorBox.hidden = false;
            } else {
                container.innerHTML =
                    '<p class="error-message">Unable to load books. Please try again.</p>';
            }

        } finally {

            if (loading) loading.hidden = true;

        }

    }

    /* =================================================
       FILTER AND SORT BOOKS
    ================================================= */

    function renderFilteredBooks() {

        const container = document.getElementById("allBooks");
        const count = document.getElementById("bookCount");

        const empty = document.getElementById("emptyBooks");

        const searchInput = document.getElementById("bookSearch");
        const categoryFilter = document.getElementById("categoryFilter");
        const sortSelect = document.getElementById("sortBooks");

        if (!container) return;

        const search = searchInput?.value
            ?.trim()
            .toLowerCase() || "";

        const category = categoryFilter?.value || "";

        const sort = sortSelect?.value || "latest";

        let filtered = [...allBooks];

        // Search filter
        if (search) {

            filtered = filtered.filter(book => {

                const searchableText = [
                    book.title,
                    book.author,
                    book.description,
                    getBookCategory(book)
                ].join(" ").toLowerCase();

                return searchableText.includes(search);

            });

        }

        // Category filter
        if (category) {

            filtered = filtered.filter(book => {

                return String(book.category_id) === String(category);

            });

        }

        // Sorting
        switch (sort) {

            case "price-low":
                filtered.sort((a, b) =>
                    Number(a.price || 0) - Number(b.price || 0)
                );
                break;

            case "price-high":
                filtered.sort((a, b) =>
                    Number(b.price || 0) - Number(a.price || 0)
                );
                break;

            case "title":
                filtered.sort((a, b) =>
                    String(a.title || "").localeCompare(
                        String(b.title || "")
                    )
                );
                break;

            case "oldest":
                filtered.sort((a, b) =>
                    new Date(a.created_at) - new Date(b.created_at)
                );
                break;

            default:
                filtered.sort((a, b) =>
                    new Date(b.created_at) - new Date(a.created_at)
                );

        }

        displayBooks(container, filtered);

        if (count) {
            count.textContent =
                `${filtered.length} book${filtered.length === 1 ? "" : "s"} found`;
        }

        if (empty) {
            empty.hidden = filtered.length !== 0;
        }

    }

    /* =================================================
       BOOKS PAGE EVENTS
    ================================================= */

    function setupBookFilters() {

        const searchInput = document.getElementById("bookSearch");
        const categoryFilter = document.getElementById("categoryFilter");
        const sortSelect = document.getElementById("sortBooks");

        const resetButton = document.getElementById("resetFilters");
        const retryButton = document.getElementById("retryBooks");

        if (searchInput) {

            searchInput.addEventListener(
                "input",
                renderFilteredBooks
            );

        }

        if (categoryFilter) {

            categoryFilter.addEventListener(
                "change",
                renderFilteredBooks
            );

        }

        if (sortSelect) {

            sortSelect.addEventListener(
                "change",
                renderFilteredBooks
            );

        }

        if (resetButton) {

            resetButton.addEventListener("click", function () {

                if (searchInput) searchInput.value = "";

                if (categoryFilter) categoryFilter.value = "";

                if (sortSelect) sortSelect.value = "latest";

                renderFilteredBooks();

            });

        }

        if (retryButton) {

            retryButton.addEventListener(
                "click",
                loadAllBooks
            );

        }

    }

    /* =================================================
       SINGLE BOOK FETCH
    ================================================= */

    async function getBookById(bookId) {

        if (!bookId) {
            throw new Error("Book ID is required.");
        }

        const { data, error } = await supabase
            .from("books")
            .select(`
                *,
                categories (
                    id,
                    name
                )
            `)
            .eq("id", bookId)
            .eq("status", "published")
            .maybeSingle();

        if (error) throw error;

        return data;

    }

    /* =================================================
       INITIALIZE
    ================================================= */

    async function initializeBooks() {

        setupBookFilters();

        const isBooksPage =
            Boolean(document.getElementById("allBooks"));

        if (isBooksPage) {

            await loadAllBooks();

        } else {

            await Promise.all([
                loadFeaturedBooks(),
                loadLatestBooks()
            ]);

        }

    }

    /* =================================================
       PUBLIC API
    ================================================= */

    window.READORA_BOOKS = {

        fetchBooks,
        fetchCategories,

        getBookById,

        createBookCard,
        displayBooks,

        loadFeaturedBooks,
        loadLatestBooks,
        loadAllBooks,

        renderFilteredBooks,

        getAllBooks: () => [...allBooks],
        getAllCategories: () => [...allCategories]

    };

    document.addEventListener(
        "DOMContentLoaded",
        initializeBooks
    );

})();
