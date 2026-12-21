
/* =====================================================
   READORA - CUSTOMER LIBRARY
   File: js/library.js
===================================================== */

(function () {
    "use strict";

    const supabase = window.READORA?.getSupabase?.();
    const AUTH = window.READORA_AUTH;
    const CONFIG = window.READORA_CONFIG || {};
    const UTILS = window.READORA_UTILS || {};

    if (!supabase) {
        console.error("READORA: Supabase client not available.");
        return;
    }

    let libraryBooks = [];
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

    function formatDate(date) {

        return UTILS.formatDate
            ? UTILS.formatDate(date)
            : date
                ? new Date(date).toLocaleDateString("en-IN")
                : "—";

    }

    function showMessage(message, type = "info") {

        if (UTILS.showToast) {
            UTILS.showToast(message, type);
        } else {
            alert(message);
        }

    }

    function getCover(book) {

        return book.cover_url ||
            CONFIG.defaultBookCover ||
            "assets/images/default-book.png";

    }

    /* =================================================
       LOADING / EMPTY / ERROR STATES
    ================================================= */

    function showLoading() {

        const loading = getElement("libraryLoading");
        const grid = getElement("libraryBooks");
        const empty = getElement("emptyLibrary");
        const error = getElement("libraryError");

        if (loading) loading.hidden = false;
        if (grid) grid.hidden = true;
        if (empty) empty.hidden = true;
        if (error) error.hidden = true;

    }

    function showEmpty() {

        const loading = getElement("libraryLoading");
        const grid = getElement("libraryBooks");
        const empty = getElement("emptyLibrary");
        const error = getElement("libraryError");

        if (loading) loading.hidden = true;
        if (grid) grid.hidden = true;
        if (empty) empty.hidden = false;
        if (error) error.hidden = true;

    }

    function showError() {

        const loading = getElement("libraryLoading");
        const grid = getElement("libraryBooks");
        const empty = getElement("emptyLibrary");
        const error = getElement("libraryError");

        if (loading) loading.hidden = true;
        if (grid) grid.hidden = true;
        if (empty) empty.hidden = true;
        if (error) error.hidden = false;

    }

    function showBooks() {

        const loading = getElement("libraryLoading");
        const grid = getElement("libraryBooks");
        const empty = getElement("emptyLibrary");
        const error = getElement("libraryError");

        if (loading) loading.hidden = true;
        if (grid) grid.hidden = false;
        if (empty) empty.hidden = true;
        if (error) error.hidden = true;

    }

    /* =================================================
       FETCH PURCHASED BOOKS
    ================================================= */

    async function fetchLibraryBooks() {

        currentUser = await AUTH?.getCurrentUser?.();

        if (!currentUser) {
            window.location.href =
                "login.html?redirect=%2Fmy-library.html";
            return [];
        }

        const { data, error } = await supabase
            .from("book_access")
            .select(`
                id,
                user_id,
                book_id,
                granted_at,
                books (
                    id,
                    title,
                    author,
                    description,
                    short_description,
                    cover_url,
                    language,
                    page_count,
                    preview_url,
                    status
                )
            `)
            .eq("user_id", currentUser.id)
            .order("granted_at", {
                ascending: false
            });

        if (error) throw error;

        return (data || [])
            .filter(item =>
                item.books &&
                item.books.status === "published"
            )
            .map(item => ({
                access_id: item.id,
                purchased_at: item.granted_at,
                ...item.books
            }));

    }

    /* =================================================
       CREATE LIBRARY CARD
    ================================================= */

    function createLibraryCard(book) {

        const id = escapeHTML(book.id);
        const title = escapeHTML(book.title || "Untitled Book");
        const author = escapeHTML(book.author || "Unknown Author");
        const cover = escapeHTML(getCover(book));

        const description = escapeHTML(
            book.short_description ||
            book.description ||
            "Your purchased digital book."
        );

        const purchasedDate = formatDate(book.purchased_at);

        return `
            <article class="library-book-card"
                data-book-id="${id}">

                <div class="library-book-cover">

                    <img
                        src="${cover}"
                        alt="${title} cover"
                        loading="lazy"
                        onerror="this.onerror=null;this.src='assets/images/default-book.png';"
                    >

                </div>

                <div class="library-book-info">

                    <h3>${title}</h3>

                    <p class="library-author">
                        By ${author}
                    </p>

                    <p class="library-description">
                        ${description}
                    </p>

                    <p class="library-purchase-date">
                        Added: ${purchasedDate}
                    </p>

                    <div class="library-book-actions">

                        <button
                            type="button"
                            class="btn btn-primary"
                            data-read-book="${id}"
                        >
                            Read Book
                        </button>

                        <button
                            type="button"
                            class="btn btn-secondary"
                            data-download-book="${id}"
                        >
                            Download
                        </button>

                    </div>

                </div>

            </article>
        `;

    }

    /* =================================================
       DISPLAY LIBRARY
    ================================================= */

    function displayLibrary(books) {

        const container = getElement("libraryBooks");

        if (!container) return;

        if (!books || books.length === 0) {
            showEmpty();
            updateLibraryStats([]);
            return;
        }

        container.innerHTML = books
            .map(createLibraryCard)
            .join("");

        container.hidden = false;

        showBooks();

        updateLibraryStats(books);

        setupBookActionButtons();

    }

    /* =================================================
       LIBRARY STATISTICS
    ================================================= */

    function updateLibraryStats(books) {

        const totalBooks = getElement("totalLibraryBooks");
        const totalPages = getElement("totalLibraryPages");
        const totalLanguages = getElement("totalLibraryLanguages");

        if (totalBooks) {
            totalBooks.textContent = books.length;
        }

        if (totalPages) {

            const pages = books.reduce(
                (total, book) =>
                    total + Number(book.page_count || 0),
                0
            );

            totalPages.textContent = pages;
        }

        if (totalLanguages) {

            const languages = new Set(
                books.map(book => book.language).filter(Boolean)
            );

            totalLanguages.textContent = languages.size;
        }

    }

    /* =================================================
       SEARCH LIBRARY
    ================================================= */

    function searchLibrary(searchText) {

        const search = String(searchText || "")
            .trim()
            .toLowerCase();

        const filtered = libraryBooks.filter(book => {

            const searchableText = [
                book.title,
                book.author,
                book.description,
                book.language
            ].join(" ").toLowerCase();

            return searchableText.includes(search);

        });

        displayLibrary(filtered);

    }

    /* =================================================
       SECURE BOOK ACCESS
    ================================================= */

    async function requestSecureBookURL(bookId) {

        if (!currentUser) {
            throw new Error("Please log in first.");
        }

        const { data, error } = await supabase.functions.invoke(
            "generate-download",
            {
                body: {
                    book_id: bookId
                }
            }
        );

        if (error) throw error;

        if (!data?.url) {
            throw new Error(
                "Secure book URL could not be generated."
            );
        }

        return data.url;

    }

    /* =================================================
       READ BOOK
    ================================================= */

    async function readBook(bookId, button = null) {

        const originalText = button?.textContent;

        try {

            if (button) {
                button.disabled = true;
                button.textContent = "Opening...";
            }

            const url = await requestSecureBookURL(bookId);

            window.open(
                url,
                "_blank",
                "noopener,noreferrer"
            );

        } catch (error) {

            console.error("Read book error:", error);

            showMessage(
                error.message || "Unable to open book.",
                "error"
            );

        } finally {

            if (button) {
                button.disabled = false;
                button.textContent = originalText || "Read Book";
            }

        }

    }

    /* =================================================
       DOWNLOAD BOOK
    ================================================= */

    async function downloadBook(bookId, button = null) {

        const originalText = button?.textContent;

        try {

            if (button) {
                button.disabled = true;
                button.textContent = "Preparing...";
            }

            const url = await requestSecureBookURL(bookId);

            const link = document.createElement("a");

            link.href = url;

            link.download = "";

            link.rel = "noopener noreferrer";

            document.body.appendChild(link);

            link.click();

            link.remove();

        } catch (error) {

            console.error("Download book error:", error);

            showMessage(
                error.message || "Unable to download book.",
                "error"
            );

        } finally {

            if (button) {
                button.disabled = false;
                button.textContent = originalText || "Download";
            }

        }

    }

    /* =================================================
       ACTION BUTTONS
    ================================================= */

    function setupBookActionButtons() {

        document.querySelectorAll("[data-read-book]")
            .forEach(button => {

                button.addEventListener("click", function () {

                    readBook(
                        this.dataset.readBook,
                        this
                    );

                });

            });

        document.querySelectorAll("[data-download-book]")
            .forEach(button => {

                button.addEventListener("click", function () {

                    downloadBook(
                        this.dataset.downloadBook,
                        this
                    );

                });

            });

    }

    /* =================================================
       LOAD CUSTOMER LIBRARY
    ================================================= */

    async function loadLibrary() {

        showLoading();

        try {

            libraryBooks = await fetchLibraryBooks();

            displayLibrary(libraryBooks);

        } catch (error) {

            console.error("Library loading error:", error);

            showError();

        }

    }

    /* =================================================
       EVENT LISTENERS
    ================================================= */

    function setupLibraryEvents() {

        const searchInput = getElement("librarySearch");

        const retryButton = getElement("retryLibrary");

        if (searchInput) {

            searchInput.addEventListener("input", function () {

                searchLibrary(this.value);

            });

        }

        if (retryButton) {

            retryButton.addEventListener(
                "click",
                loadLibrary
            );

        }

    }

    /* =================================================
       INITIALIZE
    ================================================= */

    function initialize() {

        if (!getElement("libraryBooks")) return;

        setupLibraryEvents();

        loadLibrary();

    }

    /* =================================================
       PUBLIC API
    ================================================= */

    window.READORA_LIBRARY = {

        load: loadLibrary,

        search: searchLibrary,

        read: readBook,

        download: downloadBook,

        getBooks: () => [...libraryBooks]

    };

    document.addEventListener(
        "DOMContentLoaded",
        initialize
    );

})();
