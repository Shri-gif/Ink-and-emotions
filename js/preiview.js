
/* =====================================================
   READORA - BOOK PREVIEW SYSTEM
   File: js/preview.js
===================================================== */

(function () {
    "use strict";

    const CONFIG = window.READORA_CONFIG || {};
    const UTILS = window.READORA_UTILS || {};

    const MAX_PREVIEW_PAGES =
        Number(CONFIG.freePreviewPages) || 5;

    let pdfDocument = null;
    let currentPage = 1;
    let totalPreviewPages = 0;
    let rendering = false;

    let pdfCanvas = null;
    let pdfContext = null;

    /* =================================================
       PDF.JS INITIALIZATION
    ================================================= */

    function getPDFJS() {

        if (!window.pdfjsLib) {
            throw new Error(
                "PDF.js library is not loaded."
            );
        }

        return window.pdfjsLib;

    }

    function initializePDFJS() {

        if (!window.pdfjsLib) return;

        window.pdfjsLib.GlobalWorkerOptions.workerSrc =
            "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";

    }

    /* =================================================
       DOM HELPERS
    ================================================= */

    function getElement(id) {
        return document.getElementById(id);
    }

    function showMessage(message, type = "info") {

        if (UTILS.showToast) {
            UTILS.showToast(message, type);
        } else {
            console.log(message);
        }

    }

    function getPreviewElements() {

        return {
            modal: getElement("previewModal"),
            canvas: getElement("previewCanvas"),
            pageNumber: getElement("previewPageNumber"),
            totalPages: getElement("previewTotalPages"),
            previous: getElement("previewPrevious"),
            next: getElement("previewNext"),
            close: getElement("closePreview"),
            loading: getElement("previewLoading"),
            error: getElement("previewError")
        };

    }

    /* =================================================
       SHOW / HIDE PREVIEW MODAL
    ================================================= */

    function showModal() {

        const elements = getPreviewElements();

        if (!elements.modal) {
            showMessage(
                "Preview viewer is not available on this page.",
                "error"
            );
            return false;
        }

        elements.modal.hidden = false;

        document.body.classList.add("preview-open");

        return true;

    }

    function hideModal() {

        const elements = getPreviewElements();

        if (elements.modal) {
            elements.modal.hidden = true;
        }

        document.body.classList.remove("preview-open");

    }

    /* =================================================
       LOADING STATE
    ================================================= */

    function setLoading(loading) {

        const elements = getPreviewElements();

        if (elements.loading) {
            elements.loading.hidden = !loading;
        }

        if (elements.canvas) {
            elements.canvas.hidden = loading;
        }

        if (elements.error) {
            elements.error.hidden = true;
        }

    }

    function showError(message) {

        const elements = getPreviewElements();

        setLoading(false);

        if (elements.error) {

            elements.error.hidden = false;

            elements.error.textContent = message;

        } else {

            showMessage(message, "error");

        }

    }

    /* =================================================
       RENDER PDF PAGE
    ================================================= */

    async function renderPage(pageNumber) {

        if (!pdfDocument || rendering) return;

        if (
            pageNumber < 1 ||
            pageNumber > totalPreviewPages
        ) {
            return;
        }

        rendering = true;

        setLoading(true);

        try {

            const page = await pdfDocument.getPage(pageNumber);

            const elements = getPreviewElements();

            pdfCanvas = elements.canvas;

            if (!pdfCanvas) {
                throw new Error("Preview canvas not found.");
            }

            pdfContext = pdfCanvas.getContext("2d");

            const viewport = page.getViewport({
                scale: 1.5
            });

            pdfCanvas.width = viewport.width;
            pdfCanvas.height = viewport.height;

            await page.render({
                canvasContext: pdfContext,
                viewport: viewport
            }).promise;

            currentPage = pageNumber;

            updateNavigation();

            setLoading(false);

        } catch (error) {

            console.error("PDF rendering error:", error);

            showError("Unable to display this preview page.");

        } finally {

            rendering = false;

        }

    }

    /* =================================================
       UPDATE PAGE NAVIGATION
    ================================================= */

    function updateNavigation() {

        const elements = getPreviewElements();

        if (elements.pageNumber) {
            elements.pageNumber.textContent = currentPage;
        }

        if (elements.totalPages) {
            elements.totalPages.textContent = totalPreviewPages;
        }

        if (elements.previous) {
            elements.previous.disabled = currentPage <= 1;
        }

        if (elements.next) {
            elements.next.disabled =
                currentPage >= totalPreviewPages;
        }

    }

    /* =================================================
       LOAD PDF PREVIEW
    ================================================= */

    async function openPreview(previewUrl, bookId = null) {

        if (!previewUrl) {

            showMessage(
                "Preview is not available.",
                "warning"
            );

            return false;
        }

        try {

            initializePDFJS();

            const pdfjs = getPDFJS();

            if (!showModal()) {
                return false;
            }

            setLoading(true);

            pdfDocument = null;

            currentPage = 1;

            totalPreviewPages = 0;

            const loadingTask = pdfjs.getDocument({
                url: previewUrl
            });

            pdfDocument = await loadingTask.promise;

            // Only first five pages are accessible here.
            totalPreviewPages = Math.min(
                pdfDocument.numPages,
                MAX_PREVIEW_PAGES
            );

            if (totalPreviewPages < 1) {
                throw new Error("No preview pages found.");
            }

            const elements = getPreviewElements();

            if (elements.error) {
                elements.error.hidden = true;
            }

            updateNavigation();

            await renderPage(1);

            return true;

        } catch (error) {

            console.error("Preview loading error:", error);

            showError(
                "Unable to load preview. Please try again later."
            );

            return false;

        }

    }

    /* =================================================
       NEXT PAGE
    ================================================= */

    async function nextPage() {

        if (currentPage < totalPreviewPages) {
            await renderPage(currentPage + 1);
        }

    }

    /* =================================================
       PREVIOUS PAGE
    ================================================= */

    async function previousPage() {

        if (currentPage > 1) {
            await renderPage(currentPage - 1);
        }

    }

    /* =================================================
       CLOSE PREVIEW
    ================================================= */

    function closePreview() {

        hideModal();

        if (pdfDocument) {

            pdfDocument.destroy().catch(error => {
                console.warn("PDF cleanup error:", error);
            });

            pdfDocument = null;

        }

        currentPage = 1;
        totalPreviewPages = 0;
        rendering = false;

    }

    /* =================================================
       EVENT LISTENERS
    ================================================= */

    function setupPreviewEvents() {

        const elements = getPreviewElements();

        if (elements.next) {
            elements.next.addEventListener(
                "click",
                nextPage
            );
        }

        if (elements.previous) {
            elements.previous.addEventListener(
                "click",
                previousPage
            );
        }

        if (elements.close) {
            elements.close.addEventListener(
                "click",
                closePreview
            );
        }

        if (elements.modal) {

            elements.modal.addEventListener(
                "click",
                function (event) {

                    if (event.target === elements.modal) {
                        closePreview();
                    }

                }
            );

        }

        document.addEventListener(
            "keydown",
            function (event) {

                const modal = getPreviewElements().modal;

                if (!modal || modal.hidden) return;

                if (event.key === "Escape") {
                    closePreview();
                }

                if (event.key === "ArrowRight") {
                    nextPage();
                }

                if (event.key === "ArrowLeft") {
                    previousPage();
                }

            }
        );

    }

    /* =================================================
       INITIALIZE
    ================================================= */

    function initialize() {

        initializePDFJS();

        setupPreviewEvents();

    }

    /* =================================================
       PUBLIC API
    ================================================= */

    window.READORA_PREVIEW = {

        open: openPreview,

        close: closePreview,

        next: nextPage,

        previous: previousPage,

        getCurrentPage: () => currentPage,

        getTotalPages: () => totalPreviewPages

    };

    document.addEventListener(
        "DOMContentLoaded",
        initialize
    );

})();
