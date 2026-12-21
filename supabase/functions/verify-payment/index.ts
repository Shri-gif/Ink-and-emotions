
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  const respond = (data: unknown, status = 200) =>
    new Response(JSON.stringify(data), {
      status,
      headers: {
        ...corsHeaders,
        "Content-Type": "application/json",
      },
    });

  try {
    if (req.method !== "POST") {
      return respond({ error: "Method not allowed" }, 405);
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

    const authHeader = req.headers.get("Authorization");

    if (!authHeader) {
      return respond({ error: "Authentication required" }, 401);
    }

    // Verify logged-in user.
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
      return respond({ error: "Invalid session" }, 401);
    }

    // Admin/service client.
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

    // Confirm active admin status.
    const { data: adminRecord, error: adminError } =
      await adminClient
        .from("admin_users")
        .select("user_id, is_active")
        .eq("user_id", user.id)
        .eq("is_active", true)
        .maybeSingle();

    if (adminError || !adminRecord) {
      return respond(
        { error: "Only active administrators can verify payments" },
        403
      );
    }

    const body = await req.json();

    const paymentId = body.payment_id;
    const gatewayPaymentId = body.transaction_id;

    if (
      typeof paymentId !== "string" ||
      typeof gatewayPaymentId !== "string" ||
      gatewayPaymentId.trim().length < 4 ||
      gatewayPaymentId.trim().length > 100
    ) {
      return respond(
        { error: "Valid payment ID and transaction ID are required" },
        400
      );
    }

    // Fetch payment.
    const { data: payment, error: paymentError } =
      await adminClient
        .from("payments")
        .select("id, order_id, amount, currency, status, gateway")
        .eq("id", paymentId)
        .single();

    if (paymentError || !payment) {
      return respond({ error: "Payment not found" }, 404);
    }

    if (payment.gateway !== "upi_manual") {
      return respond(
        { error: "Unsupported payment method" },
        400
      );
    }

    if (payment.status === "success") {
      return respond({
        success: true,
        message: "Payment already verified",
      });
    }

    if (payment.status !== "pending") {
      return respond(
        { error: "Payment is not pending" },
        400
      );
    }

    // Verify actual order amount and ownership.
    const { data: order, error: orderError } =
      await adminClient
        .from("orders")
        .select("id, user_id, total_amount, currency, status")
        .eq("id", payment.order_id)
        .single();

    if (orderError || !order) {
      return respond({ error: "Order not found" }, 404);
    }

    if (
      Number(payment.amount) !== Number(order.total_amount) ||
      payment.currency !== order.currency ||
      order.status !== "pending"
    ) {
      return respond(
        { error: "Order and payment details do not match" },
        400
      );
    }

    // Record the admin-verified transaction.
    // This endpoint must only be called after checking
    // the actual incoming bank/UPI transaction.
    const { data: result, error: completionError } =
      await adminClient.rpc("complete_verified_payment", {
        p_payment_id: payment.id,
        p_gateway_payment_id: gatewayPaymentId.trim(),
        p_gateway_signature_verified: true,
        p_webhook_event_id: null,
      });

    if (completionError) {
      console.error("Payment completion error:", completionError);

      return respond(
        { error: "Unable to complete payment verification" },
        500
      );
    }

    return respond({
      success: true,
      message: "Payment verified and book access granted",
      result,
    });

  } catch (error) {
    console.error("Verify payment error:", error);

    return respond(
      { error: "Payment verification failed" },
      500
    );
  }
});
