
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const UPI_ID = "readora@ptyes";
const STORE_NAME = "READORA";

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  const jsonResponse = (data: unknown, status = 200) =>
    new Response(JSON.stringify(data), {
      status,
      headers: {
        ...corsHeaders,
        "Content-Type": "application/json",
      },
    });

  try {
    if (req.method !== "POST") {
      return jsonResponse({ error: "Method not allowed" }, 405);
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

    const authHeader = req.headers.get("Authorization");

    if (!authHeader) {
      return jsonResponse({ error: "Login required" }, 401);
    }

    // Authenticate customer.
    const authClient = createClient(supabaseUrl, anonKey, {
      global: {
        headers: {
          Authorization: authHeader,
        },
      },
    });

    const {
      data: { user },
      error: authError,
    } = await authClient.auth.getUser();

    if (authError || !user) {
      return jsonResponse({ error: "Invalid session" }, 401);
    }

    // Server-side database access.
    const adminClient = createClient(
      supabaseUrl,
      serviceKey,
      {
        auth: {
          persistSession: false,
          autoRefreshToken: false,
        },
      }
    );

    const body = await req.json();
    const orderId = body.order_id;

    if (
      typeof orderId !== "string" ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(orderId)
    ) {
      return jsonResponse({ error: "Invalid order ID" }, 400);
    }

    // Fetch customer's order.
    const { data: order, error: orderError } =
      await adminClient
        .from("orders")
        .select("id, order_number, user_id, status, currency")
        .eq("id", orderId)
        .eq("user_id", user.id)
        .single();

    if (orderError || !order) {
      return jsonResponse({ error: "Order not found" }, 404);
    }

    if (order.status !== "pending") {
      return jsonResponse(
        { error: "This order cannot be paid" },
        400
      );
    }

    if (order.currency !== "INR") {
      return jsonResponse(
        { error: "Only INR payments are supported" },
        400
      );
    }

    // Fetch order items.
    const { data: items, error: itemsError } =
      await adminClient
        .from("order_items")
        .select("book_id, quantity")
        .eq("order_id", order.id);

    if (itemsError || !items || items.length === 0) {
      return jsonResponse(
        { error: "No books found in this order" },
        400
      );
    }

    const bookIds = items.map((item) => item.book_id);

    // Fetch actual book prices from database.
    const { data: books, error: booksError } =
      await adminClient
        .from("books")
        .select("id, price, status")
        .in("id", bookIds);

    if (booksError || !books || books.length !== bookIds.length) {
      return jsonResponse(
        { error: "Unable to verify book prices" },
        400
      );
    }

    let totalAmount = 0;

    for (const item of items) {
      const book = books.find(
        (b) => b.id === item.book_id
      );

      if (!book || book.status !== "published") {
        return jsonResponse(
          { error: "A selected book is unavailable" },
          400
        );
      }

      const price = Number(book.price);
      const quantity = Number(item.quantity);

      if (
        !Number.isFinite(price) ||
        price < 0 ||
        !Number.isInteger(quantity) ||
        quantity < 1
      ) {
        return jsonResponse(
          { error: "Invalid book price or quantity" },
          400
        );
      }

      totalAmount += price * quantity;
    }

    totalAmount = Number(totalAmount.toFixed(2));

    if (totalAmount <= 0) {
      return jsonResponse(
        { error: "Invalid payment amount" },
        400
      );
    }

    // Save server-calculated order amount.
    const { error: updateError } = await adminClient
      .from("orders")
      .update({ total_amount: totalAmount })
      .eq("id", order.id);

    if (updateError) {
      throw updateError;
    }

    // Reuse an existing pending UPI payment if available.
    const { data: existingPayment } = await adminClient
      .from("payments")
      .select("id, amount, currency")
      .eq("order_id", order.id)
      .eq("user_id", user.id)
      .eq("gateway", "upi_manual")
      .eq("status", "pending")
      .maybeSingle();

    let paymentId: string;

    if (existingPayment) {
      if (
        Number(existingPayment.amount) !== totalAmount ||
        existingPayment.currency !== "INR"
      ) {
        return jsonResponse(
          { error: "Existing payment amount mismatch" },
          400
        );
      }

      paymentId = existingPayment.id;
    } else {
      const { data: payment, error: paymentError } =
        await adminClient
          .from("payments")
          .insert({
            order_id: order.id,
            user_id: user.id,
            gateway: "upi_manual",
            amount: totalAmount,
            currency: "INR",
            status: "pending",
            payment_method: "UPI",
          })
          .select("id")
          .single();

      if (paymentError || !payment) {
        throw paymentError || new Error("Payment creation failed");
      }

      paymentId = payment.id;
    }

    // Generate UPI payment intent.
    const upiParams = new URLSearchParams({
      pa: UPI_ID,
      pn: STORE_NAME,
      am: totalAmount.toFixed(2),
      cu: "INR",
      tn: `READORA Order ${order.order_number}`,
      tr: order.order_number,
    });

    const upiUrl = `upi://pay?${upiParams.toString()}`;

    return jsonResponse({
      success: true,
      payment_id: paymentId,
      order_id: order.id,
      amount: totalAmount,
      currency: "INR",
      payment_status: "pending",
      upi_url: upiUrl,
      message: "UPI payment intent created",
    });

  } catch (error) {
    console.error("Create payment error:", error);

    return jsonResponse(
      { error: "Unable to create payment. Please try again." },
      500
    );
  }
});
