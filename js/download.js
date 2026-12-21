
(function () {
  "use strict";

  const supabase = window.supabaseClient;

  /**
   * Download a purchased ebook securely.
   * Call this function with the book ID from My Library.
   */
  window.downloadPurchasedBook = async function (bookId) {
    if (!supabase) {
      alert("Connection unavailable. Please refresh the page.");
      return;
    }

    if (!bookId) {
      alert("Book information is missing.");
      return;
    }

    // Open a blank tab immediately to avoid popup blocking.
    const downloadTab = window.open("about:blank", "_blank");

    if (!downloadTab) {
      alert("Please allow pop-ups for downloading ebooks.");
      return;
    }

    try {
      // Check customer login
      const {
        data: { user },
        error: authError
      } = await supabase.auth.getUser();

      if (authError || !user) {
        downloadTab.close();
        alert("Please login to download your ebook.");
        window.location.href = "login.html";
        return;
      }

      // Request secure download URL
      const {
        data,
        error
      } = await supabase.functions.invoke("generate-download", {
        body: {
          book_id: bookId
        }
      });

      if (error) {
        throw error;
      }

      if (!data || !data.success || !data.download_url) {
        throw new Error(
          data?.message || "Download link could not be generated."
        );
      }

      // Open the temporary signed URL
      downloadTab.location.href = data.download_url;

      console.log(
        "Download link generated. Expires in:",
        data.expires_in_seconds,
        "seconds."
      );

    } catch (error) {
      console.error("Ebook download error:", error);

      if (downloadTab && !downloadTab.closed) {
        downloadTab.close();
      }

      alert(
        error.message ||
        "Unable to download ebook. Please try again."
      );
    }
  };

})();
