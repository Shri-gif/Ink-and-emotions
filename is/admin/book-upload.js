
/* =====================================================
   READORA - BOOK UPLOAD
   File: js/admin/book-upload.js
   ===================================================== */

(function () {
    "use strict";

    const BookUpload = {

        client: null,

        BUCKETS: {
            covers: "book-covers",
            previews: "book-previews",
            purchased: "purchased-books"
        },

        MAX_COVER_SIZE: 5 * 1024 * 1024,
        MAX_PDF_SIZE: 100 * 1024 * 1024,

        init: function () {
            this.client = window.READORA?.getSupabase?.();

            if (!this.client) {
                console.error("Supabase client unavailable.");
                return;
            }

            this.bindEvents();
        },

        bindEvents: function () {
            const coverInput = document.querySelector(
                "#bookCover"
            );

            const pdfInput = document.querySelector(
                "#bookPDF"
            );

            if (coverInput) {
                coverInput.addEventListener("change", event => {
                    this.previewCover(event.target.files[0]);
                });
            }

            if (pdfInput) {
                pdfInput.addEventListener("change", event => {
                    this.previewPDFInfo(event.target.files[0]);
                });
            }
        },

        validateCover: function (file) {
            if (!file) {
                throw new Error("Book cover select karein.");
            }

            if (!file.type.startsWith("image/")) {
                throw new Error("Cover file image honi chahiye.");
            }

            if (file.size > this.MAX_COVER_SIZE) {
                throw new Error("Cover image 5 MB se chhoti honi chahiye.");
            }

            return true;
        },

        validatePDF: function (file) {
            if (!file) {
                throw new Error("Book PDF select karein.");
            }

            const isPDF =
                file.type === "application/pdf" ||
                file.name.toLowerCase().endsWith(".pdf");

            if (!isPDF) {
                throw new Error("Please valid PDF file select karein.");
            }

            if (file.size > this.MAX_PDF_SIZE) {
                throw new Error("PDF file 100 MB se chhoti honi chahiye.");
            }

            return true;
        },

        previewCover: function (file) {
            if (!file) return;

            try {
                this.validateCover(file);

                const image = document.querySelector(
                    "#coverPreview"
                );

                if (image) {
                    const objectURL = URL.createObjectURL(file);

                    if (image.dataset.objectUrl) {
                        URL.revokeObjectURL(image.dataset.objectUrl);
                    }

                    image.src = objectURL;
                    image.dataset.objectUrl = objectURL;
                    image.hidden = false;
                }

            } catch (error) {
                this.showMessage(error.message, "error");
            }
        },

        previewPDFInfo: function (file) {
            if (!file) return;

            try {
                this.validatePDF(file);

                const info = document.querySelector(
                    "#pdfFileInfo"
                );

                if (info) {
                    info.textContent =
                        file.name + " (" + this.formatSize(file.size) + ")";
                }

            } catch (error) {
                this.showMessage(error.message, "error");
            }
        },

        async uploadCover(file, bookId) {
            this.validateCover(file);

            const extension = file.name.split(".").pop().toLowerCase();

            const path =
                bookId + "/" + Date.now() + "." + extension;

            const { data, error } = await this.client.storage
                .from(this.BUCKETS.covers)
                .upload(path, file, {
                    cacheControl: "3600",
                    upsert: false,
                    contentType: file.type
                });

            if (error) throw error;

            const { data: publicData } = this.client.storage
                .from(this.BUCKETS.covers)
                .getPublicUrl(data.path);

            return {
                path: data.path,
                url: publicData.publicUrl
            };
        },

        async generatePreview(file) {
            this.validatePDF(file);

            if (!window.PDFLib?.PDFDocument) {
                throw new Error(
                    "PDF processing library load nahi hui."
                );
            }

            const sourceBytes = await file.arrayBuffer();

            const sourcePDF = await PDFLib.PDFDocument.load(
                sourceBytes
            );

            const totalPages = sourcePDF.getPageCount();

            if (totalPages < 1) {
                throw new Error("PDF mein pages nahi hain.");
            }

            const previewPDF = await PDFLib.PDFDocument.create();

            const pageCount = Math.min(5, totalPages);

            const pages = await previewPDF.copyPages(
                sourcePDF,
                Array.from(
                    { length: pageCount },
                    (_, index) => index
                )
            );

            pages.forEach(page => {
                previewPDF.addPage(page);
            });

            const previewBytes = await previewPDF.save();

            return new Blob(
                [previewBytes],
                { type: "application/pdf" }
            );
        },

        async uploadPreview(previewBlob, bookId) {
            const path =
                bookId + "/" + Date.now() + "-preview.pdf";

            const { data, error } = await this.client.storage
                .from(this.BUCKETS.previews)
                .upload(path, previewBlob, {
                    cacheControl: "3600",
                    upsert: false,
                    contentType: "application/pdf"
                });

            if (error) throw error;

            const { data: publicData } = this.client.storage
                .from(this.BUCKETS.previews)
                .getPublicUrl(data.path);

            return {
                path: data.path,
                url: publicData.publicUrl
            };
        },

        /*
         * Full PDF is uploaded to a PRIVATE bucket.
         *
         * This method must only be called after server-side
         * authorization confirms that the current user is an admin.
         */

        async uploadFullPDF(file, bookId) {
            this.validatePDF(file);

            const path =
                bookId + "/" + Date.now() + ".pdf";

            const { data, error } = await this.client.storage
                .from(this.BUCKETS.purchased)
                .upload(path, file, {
                    cacheControl: "3600",
                    upsert: false,
                    contentType: "application/pdf"
                });

            if (error) throw error;

            return {
                path: data.path
            };
        },

        /*
         * Upload all book files.
         *
         * The full PDF path is stored in the database.
         * Do not store a public URL for the purchased PDF.
         */

        async uploadBookFiles(options) {
            const bookId = options.bookId;
            const coverFile = options.coverFile;
            const pdfFile = options.pdfFile;

            if (!bookId) {
                throw new Error("Book ID required.");
            }

            const result = {
                cover_url: null,
                cover_path: null,
                preview_url: null,
                preview_path: null,
                pdf_path: null
            };

            if (coverFile) {
                const cover = await this.uploadCover(
                    coverFile,
                    bookId
                );

                result.cover_url = cover.url;
                result.cover_path = cover.path;
            }

            if (pdfFile) {
                const previewBlob = await this.generatePreview(
                    pdfFile
                );

                const preview = await this.uploadPreview(
                    previewBlob,
                    bookId
                );

                result.preview_url = preview.url;
                result.preview_path = preview.path;

                const fullPDF = await this.uploadFullPDF(
                    pdfFile,
                    bookId
                );

                result.pdf_path = fullPDF.path;
            }

            return result;
        },

        formatSize: function (bytes) {
            if (!bytes) return "0 Bytes";

            const units = [
                "Bytes",
                "KB",
                "MB",
                "GB"
            ];

            const index = Math.floor(
                Math.log(bytes) / Math.log(1024)
            );

            return (
                (bytes / Math.pow(1024, index)).toFixed(2) +
                " " +
                units[index]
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

    window.READORA_BOOK_UPLOAD = BookUpload;

    document.addEventListener("DOMContentLoaded", function () {
        BookUpload.init();
    });

})();
