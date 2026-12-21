
/* =====================================================
   READORA - BOOK DETAILS
   File: js/book-details.js
===================================================== */

(function () {
    "use strict";

    const supabase = window.READORA?.getSupabase?.();
    const BOOKS = window.READORA_BOOKS;
    const AUTH = window.READORA_AUTH;
    const CONFIG = window.READORA_CONFIG || {};
    const UTILS = window.READORA_UTILS || {};

    if (!supabase) {
        console.error("READORA: Supabase client not available.");
        return;
    }

    let currentBook = null;
    let currentUser = null;

    /* =================================================
       HELPERS
    ================================================= */

    function getElement(id) {
        return document.getElementById(id);
    }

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

    function showMessage(message, type = "info") {

        if (UTILS.showToast) {
            UTILS.showToast(message, type);
        } else {
            alert(message);
        }

    }

    function getBookId() {

        const params = new URLSearchParams(
            window.location.search
        );

        return params.get("id");

    }

    function getCover(book) {

        return book.cover_url ||
            CONFIG.defaultBookCover ||
            "assets/images/default-book.png";

    }

    function getCategory(book) {

        return book.categories?.name ||
            book.category_name ||
            "General";

    }

    /* =================================================
       LOADING AND ERROR STATES
    ================================================= */

    function showLoading() {

        const loading = getElement("bookLoading");
        const content = getElement("bookDetailsContent");
        const error = getElement("bookNotFound");

        if (loading) loading.hidden = false;
        if (content) content.hidden = true;
        if (error) error.hidden = true;

    }

    function showContent() {

        const loading = getElement("bookLoading");
        const content = getElement("bookDetailsContent");
        const error = getElement("bookNotFound");

        if (loading) loading.hidden = true;
        if (content) content.hidden = false;
        if (error) error.hidden = true;

    }

    function showNotFound() {

        const loading = getElement("bookLoading");
        const content = getElement("bookDetailsContent");
        const error = getElement("bookNotFound");

        if (loading) loading.hidden = true;
        if (content) content.hidden = true;
        if (error) error.hidden = false;

    }

    /* =================================================
       FETCH PURCHASE ACCESS
    ================================================= */

    async function checkBookAccess(bookId, userId) {

        if (!bookId || !userId) {
            return false;
        }

        try {

            const { data, error } = await supabase
                .from("book_access")
                .select("id")
                .eq("user_id", userId)
                .eq("book_id", bookId)
                .maybeSingle();

            if (error) throw error;

            return Boolean(data);

        } catch (error) {

            console.error("Book access check error:", error);

            return false;

        }

    }

    /* =================================================
       DISPLAY BOOK DETAILS
    ================================================= */

    function renderBookDetails(book, hasAccess = false) {

        currentBook = book;

        const title = escapeHTML(book.title || "Untitled Book");
        const author = escapeHTML(book.author || "Unknown Author");
        const description = escapeHTML(
            book.description || "No description available."
        );

        const category = escapeHTML(getCategory(book));
        const language = escapeHTML(book.language || "Not specified");

        const cover = escapeHTML(getCover(book));

        const price = Number(book.price || 0);
        const mrp = Number(book.mrp || 0);

        const isFree = price <= 0;

        // Page title
        document.title = `${title} | READORA`;

        // Cover
        const coverElement = getElement("bookCover");

        if (coverElement) {

            coverElement.src = cover;
            coverElement.alt = `${title} cover`;

            coverElement.onerror = function () {
                this.onerror = null;
                this.src = "assets/images/default-book.png";
            };

        }

        // Title
        const titleElement = getElement("bookTitle");

        if (titleElement) {
            titleElement.textContent = book.title || "Untitled Book";
        }

        // Author
        const authorElement = getElement("bookAuthor");

        if (authorElement) {
            authorElement.textContent = book.author || "Unknown Author";
        }

        // Description
        const descriptionElement = getElement("bookDescription");

        if (descriptionElement) {
            descriptionElement.textContent =
                book.description || "No description available.";
        }

        // Category
        const categoryElement = getElement("bookCategory");

        if (categoryElement) {
            categoryElement.textContent = category;
        }

        // Language
        const languageElement = getElement("bookLanguage");

        if (languageElement) {
            languageElement.textContent = language;
        }

        // Page count
        const pageElement = getElement("bookPages");

        if (pageElement) {
            pageElement.textContent =
                book.page_count
                    ? `${book.page_count} Pages`
                    : "Digital Book";
        }

        // Price
        const priceElement = getElement("bookPrice");

        if (priceElement) {
            priceElement.textContent =
                isFree ? "Free" : formatPrice(price);
        }

        // MRP
        const mrpElement = getElement("bookMrp");

        if (mrpElement) {

            if (mrp > price && mrp > 0) {

                mrpElement.textContent = formatPrice(mrp);
                mrpElement.hidden = false;

            } else {

                mrpElement.hidden = true;

            }

        }

        // Discount
        const discountElement = getElement("bookDiscount");

        if (discountElement) {

            if (mrp > price && mrp > 0) {

                const discount = Math.round(
                    ((mrp - price) / mrp) * 100
                );

                discountElement.textContent =
                    `${discount}% OFF`;

                discountElement.hidden = false;

            } else {

                discountElement.hidden = true;

            }

        }

        // Purchase and library buttons
        setupPurchaseButtons(book, hasAccess);

        // Preview button
        setupPreviewButton(book);

        showContent();

    }

    /* =================================================
       PURCHASE BUTTONS
    ================================================= */

    function setupPurchaseButtons(book, hasAccess) {

        const buyButton = getElement("buyBookButton");
        const libraryButton = getElement("openLibraryButton");

        if (hasAccess) {

            if (buyButton) {
                buyButton.hidden = true;
            }

            if (libraryButton) {
                libraryButton.hidden = false;

                libraryButton.onclick = function () {
                    window.location.href = "my-library.html";
                };
            }

            return;
        }

        if (libraryButton) {
            libraryButton.hidden = true;
        }

        if (buyButton) {

            buyButton.hidden = false;

            buyButton.textContent =
                Number(book.price || 0) <= 0
                    ? "Get Free Book"
                    : "Buy Now";

            buyButton.onclick = async function () {

                const user = AUTH?.getCurrentUser
                    ? await AUTH.getCurrentUser()
                    : null;

                if (!user) {

                    const redirect = encodeURIComponent(
                        `checkout.html?book=${book.id}`
                    );

                    window.location.href =
                        `login.html?redirect=${redirect}`;

                    return;
                }

                // Free books will also be processed securely
                // by the backend in the later purchase workflow.
                window.location.href =
                    `checkout.html?book=${encodeURIComponent(book.id)}`;

            };

        }

    }

    /* =================================================
       FREE PREVIEW BUTTON
    ================================================= */

    function setupPreviewButton(book) {

        const previewButton = getElement("previewBookButton");

        if (!previewButton) return;

        previewButton.onclick = function () {

            if (!book.preview_url) {

                showMessage(
                    "Preview is not available for this book yet.",
                    "warning"
                );

                return;
            }

            window.READORA_PREVIEW?.open?.(
                book.preview_url,
                book.id
            );

        };

        previewButton.disabled = !book.preview_url;

        if (!book.preview_url) {
            previewButton.textContent = "Preview Unavailable";
        }

    }

    /* =================================================
       LOAD BOOK DETAILS
    ================================================= */

    async function loadBookDetails() {

        showLoading();

        const bookId = getBookId();

        if (!bookId) {

            showNotFound();

            return;
        }

        try {

            if (!BOOKS?.getBookById) {
                throw new Error("Books module not available.");
            }

            const book = await BOOKS.getBookById(bookId);

            if (!book) {

                showNotFound();

                return;
            }

            currentUser = AUTH?.getCurrentUser
                ? await AUTH.getCurrentUser()
                : null;

            let hasAccess = false;

            if (currentUser) {

                hasAccess = await checkBookAccess(
                    book.id,
                    currentUser.id
                );

            }

            renderBookDetails(book, hasAccess);

        } catch (error) {

            console.error("Book details error:", error);

            showNotFound();

            showMessage(
                "Unable to load book details. Please try again.",
                "error"
            );

        }

    }

    /* =================================================
       INITIALIZE
    ================================================= */

    function initialize() {

        if (!getElement("bookDetailsContent")) {
            return;
        }

        loadBookDetails();

    }

    /* =================================================
       PUBLIC API
    ================================================= */

    window.READORA_BOOK_DETAILS = {

        initialize,
        load: loadBookDetails,

        getCurrentBook: () => currentBook,

        checkAccess: checkBookAccess

    };

    document.addEventListener(
        "DOMContentLoaded",
        initialize
    );

})();
