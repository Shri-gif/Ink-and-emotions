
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

    function setVisible(id, visible) {
        const element = getElement(id);
        if (!element) return;

        element.hidden = !visible;
        element.style.display = visible ? "" : "none";
    }

    /* =================================================
       LOADING STATES
    ================================================= */

    function showLoading() {
        setVisible("libraryLoading", true);
        setVisible("libraryBooks", false);
        setVisible("emptyLibrary", false);
        setVisible("libraryError", false);
        setVisible("noLibraryResults", false);
    }

    function showEmpty() {
        setVisible("libraryLoading", false);
        setVisible("libraryBooks", false);
        setVisible("emptyLibrary", true);
        setVisible("libraryError", false);
        setVisible("noLibraryResults", false);
    }

    function showError(message) {
        setVisible("libraryLoading", false);
        setVisible("libraryBooks", false);
        setVisible("emptyLibrary", false);
        setVisible("libraryError", true);
        setVisible("noLibraryResults", false);

        const errorMessage = getElement("libraryErrorMessage");

        if (errorMessage) {
            errorMessage.textContent =
                message || "Something went wrong while loading your books.";
        }
    }

    function showBooks() {
        setVisible("libraryLoading", false);
        setVisible("libraryBooks", true);
        setVisible("emptyLibrary", false);
        setVisible("libraryError", false);
        setVisible("noLibraryResults", false);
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
                            data-read-book="${id}">
                            Read Book
                        </button>

                        <button
                            type="button"
                            class="btn btn-secondary"
                            data-download-book="${id}">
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
            if (libraryBooks.length === 0) {
                showEmpty();
            } else {
                setVisible("libraryLoading", false);
                setVisible("libraryBooks", false);
                setVisible("emptyLibrary", false);
                setVisible("libraryError", false);
                setVisible("noLibraryResults", true);
            }
            return;
        }

        container.innerHTML = books
            .map(createLibraryCard)
            .join("");

        showBooks();
    }

    /* =================================================
       LIBRARY STATISTICS
    ================================================= */

    function updateLibraryStats() {

        const totalElement = getElement("totalBooks");
        const recentElement = getElement("recentBooks");

        if (totalElement) {
            totalElement.textContent = libraryBooks.length;
        }

        const thirtyDaysAgo = Date.now() -
            (30 * 24 * 60 * 60 * 1000);

        const recentCount = libraryBooks.filter(book => {
            if (!book.purchased_at) return false;

            return new Date(book.purchased_at).getTime()
                >= thirtyDaysAgo;
        }).length;

        if (recentElement) {
            recentElement.textContent = recentCount;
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
       GENERATE SECURE BOOK URL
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

        // Edge Function returns download_url
        if (!data?.success || !data?.download_url) {
            throw new Error(
                data?.message ||
                "Secure book URL could not be generated."
            );
        }

        return data.download_url;
    }

    /* =================================================
       READ BOOK
    ================================================= */

    async function readBook(bookId, button = null) {

        const originalText = button?.textContent;

        // Open tab immediately to avoid popup blocking.
        const newTab = window.open("about:blank", "_blank");

        if (!newTab) {
            showMessage(
                "Please allow pop-ups to read your ebook.",
                "error"
            );
            return;
        }

        try {

            if (button) {
                button.disabled = true;
                button.textContent = "Opening...";
            }

            const url = await requestSecureBookURL(bookId);

            newTab.location.href = url;

        } catch (error) {

            console.error("Read book error:", error);

            if (!newTab.closed) {
                newTab.close();
            }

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
            link.rel = "noopener noreferrer";

            // Browser may ignore download for cross-origin URLs.
            link.download = "";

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

        const container = getElement("libraryBooks");

        if (!container) return;

        container.querySelectorAll("[data-read-book]")
            .forEach(button => {

                button.addEventListener("click", function () {
                    readBook(this.dataset.readBook, this);
                });

            });

        container.querySelectorAll("[data-download-book]")
            .forEach(button => {

                button.addEventListener("click", function () {
                    downloadBook(this.dataset.downloadBook, this);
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

            if (!currentUser) return;

            updateLibraryStats();
            displayLibrary(libraryBooks);
            setupBookActionButtons();

        } catch (error) {

            console.error("Library loading error:", error);

            showError(
                error.message || "Unable to load your library."
            );
        }
    }

    /* =================================================
       EVENT LISTENERS
    ================================================= */

    function setupLibraryEvents() {

        const searchInput = getElement("librarySearch");
        const retryButton = getElement("retryLibraryBtn");
        const clearSearchButton = getElement("clearLibrarySearch");

        if (searchInput) {
            searchInput.addEventListener("input", function () {
                searchLibrary(this.value);
            });
        }

        if (retryButton) {
            retryButton.addEventListener("click", loadLibrary);
        }

        if (clearSearchButton) {
            clearSearchButton.addEventListener("click", function () {

                if (searchInput) {
                    searchInput.value = "";
                }

                displayLibrary(libraryBooks);
                setupBookActionButtons();

            });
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
