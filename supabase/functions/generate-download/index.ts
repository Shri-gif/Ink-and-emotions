
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const jsonResponse = (data: unknown, status = 200) => {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      ...corsHeaders,
      "Content-Type": "application/json",
    },
  });
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return jsonResponse(
      { success: false, message: "Method not allowed." },
      405
    );
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

    if (!supabaseUrl || !serviceRoleKey) {
      throw new Error("Server configuration is missing.");
    }

    const authHeader = req.headers.get("Authorization");

    if (!authHeader) {
      return jsonResponse(
        { success: false, message: "Authentication required." },
        401
      );
    }

    const supabase = createClient(
      supabaseUrl,
      serviceRoleKey,
      {
        auth: {
          autoRefreshToken: false,
          persistSession: false,
        },
      }
    );

    // Verify customer identity
    const token = authHeader.replace(/^Bearer\s+/i, "");

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser(token);

    if (authError || !user) {
      return jsonResponse(
        { success: false, message: "Invalid or expired session." },
        401
      );
    }

    // Read requested book ID
    const body = await req.json();
    const bookId = body.book_id;

    if (!bookId || typeof bookId !== "string") {
      return jsonResponse(
        { success: false, message: "Valid book_id is required." },
        400
      );
    }

    // Verify that this customer owns the book
    const {
      data: accessRecord,
      error: accessError,
    } = await supabase
      .from("book_access")
      .select("id")
      .eq("user_id", user.id)
      .eq("book_id", bookId)
      .limit(1)
      .maybeSingle();

    if (accessError) {
      throw accessError;
    }

    if (!accessRecord) {
      return jsonResponse(
        {
          success: false,
          message: "You have not purchased this ebook.",
        },
        403
      );
    }

    // Fetch the private PDF path from the database
    const {
      data: book,
      error: bookError,
    } = await supabase
      .from("books")
      .select("id, title, pdf_path, is_active")
      .eq("id", bookId)
      .maybeSingle();

    if (bookError) {
      throw bookError;
    }

    if (!book || !book.pdf_path) {
      return jsonResponse(
        { success: false, message: "Ebook file not found." },
        404
      );
    }

    // Generate a temporary signed URL (120 seconds)
    const { data: signedData, error: signedError } =
      await supabase.storage
        .from("purchased-books")
        .createSignedUrl(book.pdf_path, 120);

    if (signedError || !signedData?.signedUrl) {
      throw signedError || new Error("Could not generate download link.");
    }

    return jsonResponse({
      success: true,
      message: "Download link generated successfully.",
      book_title: book.title,
      download_url: signedData.signedUrl,
      expires_in_seconds: 120,
    });

  } catch (error) {
    console.error("Generate download error:", error);

    return jsonResponse(
      {
        success: false,
        message: "Unable to generate download link.",
      },
      500
    );
  }
});
